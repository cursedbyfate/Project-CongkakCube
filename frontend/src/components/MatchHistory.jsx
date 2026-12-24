import { useState } from 'react'

function formatStatus(match) {
  if (match.winner === 'in_progress') {
    return { label: 'In Progress', tone: 'brick-badge--gold' }
  }
  if (match.winner === 'p1') {
    return { label: `${match.p1_name} Won`, tone: 'brick-badge--grass' }
  }
  if (match.winner === 'p2') {
    return { label: `${match.p2_name} Won`, tone: 'brick-badge--sky' }
  }
  return { label: 'Draw', tone: 'brick-badge--purple' }
}

export default function MatchHistory({
  matches,
  presets,
  loading,
  busy,
  filterPresetId,
  filterWinner,
  onChangeFilterPreset,
  onChangeFilterWinner,
  onRefresh,
  onResume,
  onUpdateNote,
  onDelete,
}) {
  const [editingNoteId, setEditingNoteId] = useState(null)
  const [noteDraft, setNoteDraft] = useState('')

  function startNoteEdit(match) {
    setEditingNoteId(match.id)
    setNoteDraft(match.note || '')
  }

  async function saveNoteEdit(match) {
    const ok = await onUpdateNote(match, noteDraft.trim())
    if (ok) {
      setEditingNoteId(null)
      setNoteDraft('')
    }
  }

  async function handleDelete(match) {
    const confirmed = window.confirm(
      `Delete match #${match.id} (${match.p1_name} vs ${match.p2_name})?`,
    )
    if (!confirmed) return
    await onDelete(match.id)
  }

  return (
    <section className="brick-panel brick-panel--sky">
      <div className="stud-strip" aria-hidden="true">
        <span className="stud-dot" />
        <span className="stud-dot" />
        <span className="stud-dot" />
        <span className="stud-dot" />
      </div>

      <div className="section-head">
        <div>
          <h2 className="section-title">Match History ({matches.length})</h2>
          <p className="muted">
            Resume unfinished brick trays, edit match notes, or clear old logs.
          </p>
        </div>
        <button
          type="button"
          className="brick-btn brick-btn--sm brick-btn--diamond"
          onClick={onRefresh}
          disabled={loading || busy}
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      <div className="form-grid" style={{ marginBottom: '16px' }}>
        <div className="brick-field">
          <label className="brick-label" htmlFor="filter-preset">
            Filter by Tray
          </label>
          <select
            id="filter-preset"
            className="brick-select"
            value={filterPresetId}
            onChange={(e) => onChangeFilterPreset(e.target.value)}
          >
            <option value="">All Brick Trays</option>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
        </div>

        <div className="brick-field">
          <label className="brick-label" htmlFor="filter-winner">
            Filter by Result
          </label>
          <select
            id="filter-winner"
            className="brick-select"
            value={filterWinner}
            onChange={(e) => onChangeFilterWinner(e.target.value)}
          >
            <option value="">All Matches</option>
            <option value="in_progress">In Progress</option>
            <option value="p1">Player 1 Won</option>
            <option value="p2">Player 2 / Bot Won</option>
            <option value="draw">Draw</option>
          </select>
        </div>
      </div>

      {loading && matches.length === 0 ? (
        <div className="empty-block">Loading match history...</div>
      ) : matches.length === 0 ? (
        <div className="empty-block">
          No matches found yet. Play a game or click Save Game mid-match!
        </div>
      ) : (
        <div className="grid-cards">
          {matches.map((match) => {
            const status = formatStatus(match)
            const isEditingNote = editingNoteId === match.id
            const canResume =
              match.winner === 'in_progress' && match.board_state?.p1Pits

            return (
              <article key={match.id} className="brick-card">
                <div
                  className="brick-card-bar"
                  style={{ backgroundColor: match.board_color }}
                  aria-hidden="true"
                >
                  <span className="stud-dot" />
                  <span className="stud-dot" />
                  <span className="stud-dot" />
                  <span className="stud-dot" />
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <h3 className="brick-card-title">
                    #{match.id} • {match.preset_name}
                  </h3>
                  <span className={`brick-badge ${status.tone}`}>{status.label}</span>
                </div>

                <div className="meta-row">
                  <span className="brick-badge">
                    <span
                      className="color-swatch"
                      style={{ backgroundColor: match.p1_color }}
                    />
                    {match.p1_name}: {match.p1_score}
                  </span>
                  <span className="brick-badge">
                    <span
                      className="color-swatch"
                      style={{ backgroundColor: match.p2_color }}
                    />
                    {match.p2_name}: {match.p2_score}
                  </span>
                  <span className="brick-badge">
                    {match.mode === 'bot' ? 'vs Bot' : '2P PvP'}
                  </span>
                  <span className="brick-badge">{match.moves_count} moves</span>
                </div>

                {isEditingNote ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <textarea
                      className="brick-textarea"
                      maxLength={240}
                      placeholder="Write a quick match note..."
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      disabled={busy}
                    />
                    <div className="row-actions">
                      <button
                        type="button"
                        className="brick-btn brick-btn--sm brick-btn--grass"
                        onClick={() => saveNoteEdit(match)}
                        disabled={busy}
                      >
                        Save Note
                      </button>
                      <button
                        type="button"
                        className="brick-btn brick-btn--sm"
                        onClick={() => setEditingNoteId(null)}
                        disabled={busy}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="muted" style={{ minHeight: '20px' }}>
                    {match.note ? `Note: ${match.note}` : 'No note added yet.'}
                  </p>
                )}

                <div className="row-actions">
                  {canResume && (
                    <button
                      type="button"
                      className="brick-btn brick-btn--sm brick-btn--grass"
                      onClick={() => onResume(match)}
                      disabled={busy}
                    >
                      Resume
                    </button>
                  )}
                  {!isEditingNote && (
                    <button
                      type="button"
                      className="brick-btn brick-btn--sm brick-btn--orange"
                      onClick={() => startNoteEdit(match)}
                      disabled={busy}
                    >
                      Edit Note
                    </button>
                  )}
                  <button
                    type="button"
                    className="brick-btn brick-btn--sm brick-btn--red"
                    onClick={() => handleDelete(match)}
                    disabled={busy}
                  >
                    Delete
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}