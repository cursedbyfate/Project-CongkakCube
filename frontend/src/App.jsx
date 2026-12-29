import { useCallback, useEffect, useMemo, useState } from 'react'
import CongkakBoard from './components/CongkakBoard.jsx'
import Header from './components/Header.jsx'
import MatchHistory from './components/MatchHistory.jsx'
import PresetManager from './components/PresetManager.jsx'
import { useRequest } from './hooks/useRequest.js'
import { matchesApi, presetsApi } from './lib/api.js'
import { isSoundEnabled, playSound, setSoundEnabled } from './lib/sound.js'

export default function App() {
  const [activeTab, setActiveTab] = useState('play')
  const [presets, setPresets] = useState([])
  const [matches, setMatches] = useState([])
  const [loadingPresets, setLoadingPresets] = useState(true)
  const [loadingMatches, setLoadingMatches] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [selectedPresetId, setSelectedPresetId] = useState(null)
  const [resumedMatch, setResumedMatch] = useState(null)
  const [boardResetKey, setBoardResetKey] = useState(0)
  const [filterPresetId, setFilterPresetId] = useState('')
  const [filterWinner, setFilterWinner] = useState('')
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled())

  const { busy, error, message, clearStatus, run } = useRequest()

  function handleToggleSound() {
    const next = !soundOn
    setSoundOn(next)
    setSoundEnabled(next)
    if (next) playSound('click', true)
  }

  const loadPresets = useCallback(async () => {
    setLoadingPresets(true)
    setLoadError('')
    try {
      const data = await presetsApi.list()
      if (!Array.isArray(data)) {
        throw new Error(
          'API returned invalid data instead of a preset list. Check VITE_API_BASE in Cloudflare Pages (no trailing / or /api) and redeploy.',
        )
      }
      setPresets(data)
      setSelectedPresetId((prev) => {
        if (prev && data.some((item) => item.id === prev)) return prev
        return data.length > 0 ? data[0].id : null
      })
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load brick trays')
    } finally {
      setLoadingPresets(false)
    }
  }, [])

  const loadMatches = useCallback(async (presetFilter, winnerFilter) => {
    setLoadingMatches(true)
    setLoadError('')
    try {
      const data = await matchesApi.list({
        presetId: presetFilter ? Number(presetFilter) : undefined,
        winner: winnerFilter || undefined,
      })
      if (!Array.isArray(data)) {
        throw new Error(
          'API returned invalid data instead of a match list. Check VITE_API_BASE in Cloudflare Pages (no trailing / or /api) and redeploy.',
        )
      }
      setMatches(data)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load match history')
    } finally {
      setLoadingMatches(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function fetchInitial() {
      setLoadingPresets(true)
      setLoadError('')
      try {
        const data = await presetsApi.list()
        if (cancelled) return
        if (!Array.isArray(data)) {
          throw new Error(
            'API returned invalid data instead of a preset list. Check VITE_API_BASE in Cloudflare Pages (no trailing / or /api) and redeploy.',
          )
        }
        setPresets(data)
        setSelectedPresetId((prev) => {
          if (prev && data.some((item) => item.id === prev)) return prev
          return data.length > 0 ? data[0].id : null
        })
      } catch (err) {
        if (cancelled) return
        setLoadError(err instanceof Error ? err.message : 'Failed to load brick trays')
      } finally {
        if (!cancelled) setLoadingPresets(false)
      }
    }
    fetchInitial()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (activeTab !== 'history') return
    loadMatches(filterPresetId, filterWinner)
  }, [activeTab, filterPresetId, filterWinner, loadMatches])

  const selectedPreset = useMemo(
    () => presets.find((item) => item.id === selectedPresetId) || presets[0] || null,
    [presets, selectedPresetId],
  )

  async function handleCreatePreset(payload) {
    const result = await run(() => presetsApi.create(payload), {
      successMessage: `Created brick tray "${payload.name}"!`,
      errorPrefix: 'Create failed',
    })
    if (!result.ok || !result.data) return false
    setPresets((prev) => [...prev, result.data])
    setSelectedPresetId((prev) => prev ?? result.data.id)
    return true
  }

  async function handleUpdatePreset(id, payload) {
    const result = await run(() => presetsApi.update(id, payload), {
      successMessage: `Updated "${payload.name}"!`,
      errorPrefix: 'Update failed',
    })
    if (!result.ok || !result.data) return false
    setPresets((prev) => prev.map((item) => (item.id === id ? result.data : item)))
    return true
  }

  async function handleDeletePreset(id) {
    const result = await run(() => presetsApi.remove(id), {
      successMessage: 'Brick tray deleted.',
      errorPrefix: 'Delete failed',
    })
    if (!result.ok) return false
    setPresets((prev) => {
      const next = prev.filter((item) => item.id !== id)
      setSelectedPresetId((current) => {
        if (current !== id) return current
        return next.length > 0 ? next[0].id : null
      })
      return next
    })
    if (resumedMatch?.preset_id === id) {
      setResumedMatch(null)
    }
    return true
  }

  function handleSelectPresetForPlay(preset) {
    clearStatus()
    setSelectedPresetId(preset.id)
    setResumedMatch(null)
    setBoardResetKey((k) => k + 1)
    setActiveTab('play')
  }

  function handleSwitchPresetInBoard(id) {
    clearStatus()
    setSelectedPresetId(id)
    setResumedMatch(null)
    setBoardResetKey((k) => k + 1)
  }

  async function persistMatch(gameData, { silent = false, msg = '' } = {}) {
    const payloadBase = {
      p1_name: gameData.p1Name,
      p2_name: gameData.p2Name,
      p1_score: gameData.p1Score,
      p2_score: gameData.p2Score,
      winner: gameData.winner,
      board_state: gameData.boardState,
      moves_count: gameData.movesCount,
      note: gameData.note || '',
    }

    const result = await run(
      () =>
        gameData.matchId
          ? matchesApi.update(gameData.matchId, payloadBase)
          : matchesApi.create({
              preset_id: gameData.presetId,
              mode: gameData.mode,
              ...payloadBase,
            }),
      {
        successMessage: silent ? '' : msg,
        errorPrefix: 'Save failed',
      },
    )

    if (!result.ok || !result.data) return null
    loadPresets()
    return result.data
  }

  async function handleUpdateMatchNoteFromModal(gameData) {
    const payload = {
      p1_name: gameData.p1Name,
      p2_name: gameData.p2Name,
      p1_score: gameData.p1Score,
      p2_score: gameData.p2Score,
      winner: gameData.winner,
      board_state: gameData.boardState,
      moves_count: gameData.movesCount,
      note: gameData.note,
    }
    const result = await run(() => matchesApi.update(gameData.matchId, payload), {
      successMessage: 'Match note saved!',
      errorPrefix: 'Note save failed',
    })
    return result.ok ? result.data : null
  }

  async function handleUpdateMatchNoteInHistory(match, noteText) {
    const payload = {
      p1_name: match.p1_name,
      p2_name: match.p2_name,
      p1_score: match.p1_score,
      p2_score: match.p2_score,
      winner: match.winner,
      board_state: match.board_state,
      moves_count: match.moves_count,
      note: noteText,
    }
    const result = await run(() => matchesApi.update(match.id, payload), {
      successMessage: `Saved note on match #${match.id}.`,
      errorPrefix: 'Update failed',
    })
    if (!result.ok || !result.data) return false
    setMatches((prev) => prev.map((item) => (item.id === match.id ? result.data : item)))
    return true
  }

  async function handleDeleteMatch(matchId) {
    const result = await run(() => matchesApi.remove(matchId), {
      successMessage: `Deleted match #${matchId}.`,
      errorPrefix: 'Delete failed',
    })
    if (!result.ok) return false
    setMatches((prev) => prev.filter((item) => item.id !== matchId))
    if (resumedMatch?.id === matchId) setResumedMatch(null)
    loadPresets()
    return true
  }

  function handleResumeMatch(match) {
    clearStatus()
    setSelectedPresetId(match.preset_id)
    setResumedMatch(match)
    setBoardResetKey((k) => k + 1)
    setActiveTab('play')
  }

  const bannerError = error || loadError

  return (
    <div className="app-shell">
      <Header
        activeTab={activeTab}
        soundOn={soundOn}
        onToggleSound={handleToggleSound}
        onChangeTab={(tab) => {
          if (tab !== activeTab) playSound('click', soundOn)
          clearStatus()
          setActiveTab(tab)
        }}
      />

      {bannerError && (
        <div className="alert-block alert-block--error" role="alert">
          <span>{bannerError}</span>
          <button
            type="button"
            className="brick-btn brick-btn--sm"
            onClick={() => {
              clearStatus()
              setLoadError('')
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {message && (
        <div className="alert-block alert-block--ok" role="status">
          <span>{message}</span>
          <button
            type="button"
            className="brick-btn brick-btn--sm"
            onClick={clearStatus}
          >
            OK
          </button>
        </div>
      )}

      <main>
        {activeTab === 'play' &&
          (loadingPresets && !selectedPreset ? (
            <div className="empty-block">Loading Congkak brick trays...</div>
          ) : selectedPreset ? (
            <CongkakBoard
              key={`${selectedPreset.id}-${resumedMatch?.id ?? 'new'}-${boardResetKey}`}
              preset={selectedPreset}
              presets={presets}
              resumedMatch={resumedMatch}
              busy={busy}
              soundOn={soundOn}
              onSelectPresetId={handleSwitchPresetInBoard}
              onOpenPresets={() => setActiveTab('presets')}
              onSaveProgress={(gameData) =>
                persistMatch(gameData, { msg: 'Game saved! Resume anytime in History.' })
              }
              onRecordFinish={(gameData) => persistMatch(gameData, { silent: true })}
              onUpdateMatchNote={handleUpdateMatchNoteFromModal}
              onClearResumed={() => setResumedMatch(null)}
              onViewHistory={() => {
                clearStatus()
                setActiveTab('history')
              }}
            />
          ) : (
            <section className="brick-panel brick-panel--gold">
              <h2 className="section-title">No Brick Trays Yet</h2>
              <p className="muted">Create your first brick tray to start playing!</p>
              <div className="row-actions" style={{ marginTop: '12px' }}>
                <button
                  type="button"
                  className="brick-btn brick-btn--grass"
                  onClick={() => setActiveTab('presets')}
                >
                  Build a Brick Tray
                </button>
              </div>
            </section>
          ))}

        {activeTab === 'presets' && (
          <PresetManager
            presets={presets}
            selectedPresetId={selectedPreset?.id ?? null}
            loading={loadingPresets}
            busy={busy}
            onRefresh={loadPresets}
            onSelectPreset={handleSelectPresetForPlay}
            onCreate={handleCreatePreset}
            onUpdate={handleUpdatePreset}
            onDelete={handleDeletePreset}
          />
        )}

        {activeTab === 'history' && (
          <MatchHistory
            matches={matches}
            presets={presets}
            loading={loadingMatches}
            busy={busy}
            filterPresetId={filterPresetId}
            filterWinner={filterWinner}
            onChangeFilterPreset={setFilterPresetId}
            onChangeFilterWinner={setFilterWinner}
            onRefresh={() => loadMatches(filterPresetId, filterWinner)}
            onResume={handleResumeMatch}
            onUpdateNote={handleUpdateMatchNoteInHistory}
            onDelete={handleDeleteMatch}
          />
        )}
      </main>
    </div>
  )
}