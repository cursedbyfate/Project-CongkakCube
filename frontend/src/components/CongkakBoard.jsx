import { useCallback, useEffect, useRef, useState } from 'react'
import {
  chooseBotMove,
  createInitialBoard,
  simulateMove,
} from '../game/congkakEngine.js'
import WinModal from './WinModal.jsx'

function StoneCubes({ count, color }) {
  const maxVisual = 12
  const shown = Math.min(count, maxVisual)
  return (
    <div className="pit-cubes" aria-hidden="true">
      {Array.from({ length: shown }).map((_, idx) => (
        <span
          key={idx}
          className="mini-cube"
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  )
}

export default function CongkakBoard({
  preset,
  presets,
  resumedMatch,
  busy,
  onSelectPresetId,
  onOpenPresets,
  onSaveProgress,
  onRecordFinish,
  onUpdateMatchNote,
  onClearResumed,
  onViewHistory,
}) {
  const initialMode = resumedMatch?.mode || 'bot'
  const initialP1 = resumedMatch?.p1_name || 'Player 1'
  const initialP2 =
    resumedMatch?.p2_name || (initialMode === 'bot' ? 'Bot Cube' : 'Player 2')
  const initialBoard =
    resumedMatch?.board_state && Array.isArray(resumedMatch.board_state.p1Pits)
      ? resumedMatch.board_state
      : createInitialBoard(preset.pit_count, preset.stones_per_pit)

  const [mode, setMode] = useState(initialMode)
  const [p1Name, setP1Name] = useState(initialP1)
  const [p2Name, setP2Name] = useState(initialP2)
  const [board, setBoard] = useState(initialBoard)
  const [movesCount, setMovesCount] = useState(resumedMatch?.moves_count || 0)
  const [activeMatchId, setActiveMatchId] = useState(resumedMatch?.id || null)
  const [savedNote, setSavedNote] = useState(resumedMatch?.note || '')
  const [speed, setSpeed] = useState('normal')
  const [animating, setAnimating] = useState(false)
  const [activeSlot, setActiveSlot] = useState(null)
  const [handCount, setHandCount] = useState(0)
  const [banner, setBanner] = useState({
    text: resumedMatch ? 'Resumed saved match!' : 'Pick a glowing pit on your side to start!',
    tone: 'info',
  })
  const [isShaking, setIsShaking] = useState(false)
  const [winner, setWinner] = useState('in_progress')

  const timerRef = useRef(null)
  const botTimerRef = useRef(null)
  const finishHandledRef = useRef(false)

  const clearTimers = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (botTimerRef.current) {
      window.clearTimeout(botTimerRef.current)
      botTimerRef.current = null
    }
  }, [])

  useEffect(() => () => clearTimers(), [clearTimers])

  const isSlotActive = (type, value) => {
    if (!activeSlot) return false
    if (type === 'store') {
      return activeSlot.type === 'store' && activeSlot.owner === value
    }
    return activeSlot.type === type && activeSlot.index === value
  }

  const handleFinish = useCallback(
    async (finalBoard, finalWinner, nextMoves) => {
      if (finishHandledRef.current) return
      finishHandledRef.current = true
      setWinner(finalWinner)

      const winLabel =
        finalWinner === 'draw'
          ? 'It is a draw!'
          : `${finalWinner === 'p1' ? p1Name : p2Name} wins!`
      setBanner({ text: `Game Over — ${winLabel}`, tone: 'gold' })

      const saved = await onRecordFinish({
        matchId: activeMatchId,
        presetId: preset.id,
        mode,
        p1Name: p1Name.trim() || 'Player 1',
        p2Name: p2Name.trim() || (mode === 'bot' ? 'Bot Cube' : 'Player 2'),
        p1Score: finalBoard.p1Store,
        p2Score: finalBoard.p2Store,
        winner: finalWinner,
        boardState: finalBoard,
        movesCount: nextMoves,
        note: savedNote,
      })

      if (saved?.id) {
        setActiveMatchId(saved.id)
      }
    },
    [
      activeMatchId,
      mode,
      onRecordFinish,
      p1Name,
      p2Name,
      preset.id,
      savedNote,
    ],
  )

  const playMove = useCallback(
    (side, pitIndex) => {
      if (animating || winner !== 'in_progress') return
      const result = simulateMove(board, side, pitIndex, { recordFrames: true })
      if (!result) return

      setAnimating(true)
      const stepDelay = speed === 'fast' ? 65 : 165
      const frames = result.frames
      let cursor = 0
      const nextMoves = movesCount + 1

      const runFrame = () => {
        if (cursor >= frames.length) {
          setBoard(result.finalBoard)
          setActiveSlot(null)
          setHandCount(0)
          setMovesCount(nextMoves)
          setAnimating(false)

          if (result.gameOver) {
            handleFinish(result.finalBoard, result.winner, nextMoves)
            return
          }

          const actorName = side === 'p1' ? p1Name : p2Name
          const nextName = result.finalBoard.currentTurn === 'p1' ? p1Name : p2Name

          if (result.extraTurn) {
            setBanner({
              text: `EXTRA TURN! ${actorName} landed in Home Store!`,
              tone: 'gold',
            })
          } else if (result.capturedCount > 0) {
            setBanner({
              text: `CAPTURE! ${actorName} scooped +${result.capturedCount} cubes!`,
              tone: 'capture',
            })
            setIsShaking(true)
            window.setTimeout(() => setIsShaking(false), 380)
          } else {
            setBanner({ text: `${nextName}'s turn`, tone: 'info' })
          }
          return
        }

        const frame = frames[cursor]
        setBoard(frame.board)
        setActiveSlot(frame.activeSlot)
        setHandCount(frame.hand)

        if (frame.event === 'relay') {
          setBanner({ text: `Relay pickup! Holding ${frame.hand} cubes...`, tone: 'info' })
        } else if (frame.event === 'capture') {
          setBanner({
            text: `TEMBAK! +${frame.capturedCount} cubes captured!`,
            tone: 'capture',
          })
          setIsShaking(true)
          window.setTimeout(() => setIsShaking(false), 380)
        } else if (frame.event === 'extra_turn') {
          setBanner({ text: 'Home Store hit! Extra Turn!', tone: 'gold' })
        }

        cursor += 1
        timerRef.current = window.setTimeout(runFrame, stepDelay)
      }

      runFrame()
    },
    [animating, board, handleFinish, movesCount, p1Name, p2Name, speed, winner],
  )

  // Bot turn trigger
  useEffect(() => {
    if (
      mode !== 'bot' ||
      board.currentTurn !== 'p2' ||
      animating ||
      winner !== 'in_progress'
    ) {
      return undefined
    }

    botTimerRef.current = window.setTimeout(() => {
      const move = chooseBotMove(board, preset.bot_level)
      if (move !== null) {
        playMove('p2', move)
      }
    }, speed === 'fast' ? 250 : 520)

    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current)
        botTimerRef.current = null
      }
    }
  }, [animating, board, mode, playMove, preset.bot_level, speed, winner])

  function resetGame(nextMode = mode) {
    clearTimers()
    finishHandledRef.current = false
    setMode(nextMode)
    setP2Name((prev) => {
      if (nextMode === 'bot') return 'Bot Cube'
      return prev === 'Bot Cube' ? 'Player 2' : prev
    })
    setBoard(createInitialBoard(preset.pit_count, preset.stones_per_pit))
    setMovesCount(0)
    setActiveMatchId(null)
    setSavedNote('')
    setWinner('in_progress')
    setAnimating(false)
    setActiveSlot(null)
    setHandCount(0)
    setBanner({ text: 'Fresh tray ready — Player 1 starts!', tone: 'info' })
    onClearResumed()
  }

  async function handleSaveMidGame() {
    if (animating || winner !== 'in_progress') return
    const saved = await onSaveProgress({
      matchId: activeMatchId,
      presetId: preset.id,
      mode,
      p1Name: p1Name.trim() || 'Player 1',
      p2Name: p2Name.trim() || (mode === 'bot' ? 'Bot Cube' : 'Player 2'),
      p1Score: board.p1Store,
      p2Score: board.p2Store,
      winner: 'in_progress',
      boardState: board,
      movesCount,
      note: savedNote,
    })

    if (saved?.id) {
      setActiveMatchId(saved.id)
      setBanner({
        text: `Match #${saved.id} saved! Resume anytime from History.`,
        tone: 'gold',
      })
    }
  }

  async function handleModalSaveNote(noteText) {
    if (!activeMatchId) return
    const updated = await onUpdateMatchNote({
      matchId: activeMatchId,
      p1Name: p1Name.trim() || 'Player 1',
      p2Name: p2Name.trim() || (mode === 'bot' ? 'Bot Cube' : 'Player 2'),
      p1Score: board.p1Store,
      p2Score: board.p2Store,
      winner,
      boardState: board,
      movesCount,
      note: noteText,
    })
    if (updated) {
      setSavedNote(updated.note)
    }
  }

  const canP1Click =
    !animating && winner === 'in_progress' && board.currentTurn === 'p1'
  const canP2Click =
    !animating &&
    winner === 'in_progress' &&
    mode === 'pvp' &&
    board.currentTurn === 'p2'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Game Controls Bar */}
      <section className="brick-panel brick-panel--sky">
        <div className="form-grid" style={{ alignItems: 'end' }}>
          <div className="brick-field">
            <label className="brick-label" htmlFor="play-tray-select">
              Brick Tray
            </label>
            <select
              id="play-tray-select"
              className="brick-select"
              value={preset.id}
              onChange={(e) => onSelectPresetId(Number(e.target.value))}
              disabled={animating}
            >
              {presets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.pit_count} pits • {item.stones_per_pit} cubes)
                </option>
              ))}
            </select>
          </div>

          <div className="brick-field">
            <label className="brick-label" htmlFor="play-mode">
              Mode
            </label>
            <select
              id="play-mode"
              className="brick-select"
              value={mode}
              onChange={(e) => resetGame(e.target.value)}
              disabled={animating}
            >
              <option value="bot">Solo vs {preset.bot_level === 'smart' ? 'Smart Bot' : 'Easy Bot'}</option>
              <option value="pvp">2-Player Pass & Play</option>
            </select>
          </div>

          <div className="brick-field">
            <label className="brick-label" htmlFor="play-p1-name">
              Player 1 Name
            </label>
            <input
              id="play-p1-name"
              type="text"
              className="brick-input"
              maxLength={40}
              value={p1Name}
              onChange={(e) => setP1Name(e.target.value)}
              disabled={animating}
            />
          </div>

          <div className="brick-field">
            <label className="brick-label" htmlFor="play-p2-name">
              {mode === 'bot' ? 'Bot Name' : 'Player 2 Name'}
            </label>
            <input
              id="play-p2-name"
              type="text"
              className="brick-input"
              maxLength={40}
              value={p2Name}
              onChange={(e) => setP2Name(e.target.value)}
              disabled={animating || mode === 'bot'}
            />
          </div>
        </div>

        <div className="row-actions" style={{ marginTop: '14px' }}>
          <button
            type="button"
            className="brick-btn brick-btn--sm brick-btn--grass"
            onClick={() => resetGame(mode)}
            disabled={animating}
          >
            New Match
          </button>
          <button
            type="button"
            className="brick-btn brick-btn--sm brick-btn--gold"
            onClick={handleSaveMidGame}
            disabled={animating || busy || winner !== 'in_progress'}
          >
            {activeMatchId ? 'Update Save' : 'Save Game'}
          </button>
          <button
            type="button"
            className={`brick-btn brick-btn--sm ${speed === 'fast' ? 'brick-btn--active' : 'brick-btn--orange'}`}
            onClick={() => setSpeed((prev) => (prev === 'normal' ? 'fast' : 'normal'))}
          >
            Speed: {speed === 'fast' ? 'Turbo' : 'Normal'}
          </button>
          <button
            type="button"
            className="brick-btn brick-btn--sm brick-btn--diamond"
            onClick={onOpenPresets}
            disabled={animating}
          >
            Edit Trays
          </button>
        </div>
      </section>

      {/* Live Status Banner */}
      <div
        className={`game-banner game-banner--${banner.tone}`}
        role="status"
        aria-live="polite"
      >
        <span>{banner.text}</span>
        <div className="meta-row">
          {handCount > 0 && (
            <span className="brick-badge brick-badge--gold">In Hand: {handCount}</span>
          )}
          <span className="brick-badge">Moves: {movesCount}</span>
          {activeMatchId && (
            <span className="brick-badge brick-badge--purple">Save #{activeMatchId}</span>
          )}
        </div>
      </div>

      {/* Main Congkak Brick Tray */}
      <section
        className={`congkak-tray ${isShaking ? 'congkak-tray--shake' : ''}`}
        style={{ backgroundColor: preset.board_color }}
        aria-label={`Congkak board using ${preset.name}`}
      >
        {/* P2 Home Store (Left) */}
        <div
          className={`home-store ${isSlotActive('store', 'p2') ? 'home-store--active' : ''}`}
          style={{ borderColor: '#1c1917' }}
        >
          <span
            className="store-owner-bar"
            style={{ backgroundColor: preset.p2_color }}
          >
            {p2Name}
          </span>
          <div className="store-count">{board.p2Store}</div>
          <StoneCubes count={board.p2Store} color={preset.p2_color} />
          <span className="store-label">HOME P2</span>
        </div>

        {/* Center Pit Rows */}
        <div className="pits-center">
          <div className="row-caption">
            <span>← {p2Name} Row {board.currentTurn === 'p2' && winner === 'in_progress' ? '(TURN)' : ''}</span>
            <span className="brick-badge" style={{ fontSize: '0.7rem' }}>
              {mode === 'bot' ? `${preset.bot_level.toUpperCase()} BOT` : 'PASS & PLAY'}
            </span>
          </div>

          <div
            className="pits-row"
            style={{ gridTemplateColumns: `repeat(${board.pitCount}, minmax(0, 1fr))` }}
          >
            {board.p2Pits.map((count, idx) => {
              const clickable = canP2Click && count > 0
              const active = isSlotActive('p2', idx)
              return (
                <button
                  key={`p2-${idx}`}
                  type="button"
                  onClick={() => playMove('p2', idx)}
                  disabled={!clickable}
                  aria-label={`${p2Name} pit ${idx + 1}, ${count} cubes`}
                  className={`pit-btn ${clickable ? 'pit-btn--ready' : ''} ${active ? 'pit-btn--active' : ''}`}
                >
                  <span className="pit-count">{count}</span>
                  <StoneCubes count={count} color={preset.p2_color} />
                  <span className="pit-index">B{idx + 1}</span>
                </button>
              )
            })}
          </div>

          <div
            className="pits-row"
            style={{ gridTemplateColumns: `repeat(${board.pitCount}, minmax(0, 1fr))` }}
          >
            {board.p1Pits.map((count, idx) => {
              const clickable = canP1Click && count > 0
              const active = isSlotActive('p1', idx)
              return (
                <button
                  key={`p1-${idx}`}
                  type="button"
                  onClick={() => playMove('p1', idx)}
                  disabled={!clickable}
                  aria-label={`${p1Name} pit ${idx + 1}, ${count} cubes`}
                  className={`pit-btn ${clickable ? 'pit-btn--ready' : ''} ${active ? 'pit-btn--active' : ''}`}
                >
                  <span className="pit-count">{count}</span>
                  <StoneCubes count={count} color={preset.p1_color} />
                  <span className="pit-index">A{idx + 1}</span>
                </button>
              )
            })}
          </div>

          <div className="row-caption">
            <span>{p1Name} Row {board.currentTurn === 'p1' && winner === 'in_progress' ? '(YOUR TURN)' : ''} →</span>
            <span className="brick-badge brick-badge--gold" style={{ fontSize: '0.7rem' }}>
              Land in Home = Extra Turn • Empty = Capture!
            </span>
          </div>
        </div>

        {/* P1 Home Store (Right) */}
        <div
          className={`home-store ${isSlotActive('store', 'p1') ? 'home-store--active' : ''}`}
          style={{ borderColor: '#1c1917' }}
        >
          <span
            className="store-owner-bar"
            style={{ backgroundColor: preset.p1_color }}
          >
            {p1Name}
          </span>
          <div className="store-count">{board.p1Store}</div>
          <StoneCubes count={board.p1Store} color={preset.p1_color} />
          <span className="store-label">HOME P1</span>
        </div>
      </section>

      {winner !== 'in_progress' && (
        <WinModal
          winner={winner}
          p1Name={p1Name}
          p2Name={p2Name}
          p1Score={board.p1Store}
          p2Score={board.p2Store}
          movesCount={movesCount}
          savedNote={savedNote}
          saving={busy}
          hasSavedMatch={Boolean(activeMatchId)}
          onSaveNote={handleModalSaveNote}
          onRematch={() => resetGame(mode)}
          onViewHistory={onViewHistory}
        />
      )}
    </div>
  )
}