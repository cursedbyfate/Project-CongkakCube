import { useState } from 'react'

export default function WinModal({
  winner,
  p1Name,
  p2Name,
  p1Score,
  p2Score,
  movesCount,
  savedNote,
  saving,
  hasSavedMatch,
  onSaveNote,
  onRematch,
  onViewHistory,
}) {
  const [note, setNote] = useState(savedNote || '')

  let headline = 'Draw Game!'
  let badgeTone = 'brick-badge--gold'
  if (winner === 'p1') {
    headline = `${p1Name} Wins!`
    badgeTone = 'brick-badge--grass'
  } else if (winner === 'p2') {
    headline = `${p2Name} Wins!`
    badgeTone = 'brick-badge--sky'
  }

  function handleNoteSubmit(event) {
    event.preventDefault()
    onSaveNote(note.trim())
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="win-title">
      <div className="modal-box">
        <div className="stud-strip" aria-hidden="true">
          <span className="stud-dot" />
          <span className="stud-dot" />
          <span className="stud-dot" />
          <span className="stud-dot" />
        </div>

        <div className="meta-row" style={{ marginBottom: '10px' }}>
          <span className={`brick-badge ${badgeTone}`}>Game Over</span>
          <span className="brick-badge">{movesCount} moves</span>
          {hasSavedMatch && (
            <span className="brick-badge brick-badge--grass">Saved to History</span>
          )}
        </div>

        <h2 id="win-title" className="section-title" style={{ fontSize: '1.35rem' }}>
          {headline}
        </h2>

        <div className="win-scores">
          <div className="win-score-cube win-score-cube--p1">
            <span className="win-score-name">{p1Name}</span>
            <span className="win-score-num">{p1Score}</span>
          </div>
          <div className="win-score-cube win-score-cube--p2">
            <span className="win-score-name">{p2Name}</span>
            <span className="win-score-num">{p2Score}</span>
          </div>
        </div>

        {hasSavedMatch && (
          <form onSubmit={handleNoteSubmit} style={{ marginTop: '14px' }}>
            <label className="brick-label" htmlFor="win-note">
              Match Note (optional)
            </label>
            <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
              <input
                id="win-note"
                type="text"
                className="brick-input"
                maxLength={240}
                placeholder="e.g. Beat Smart Bot by 4!"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={saving}
              />
              <button
                type="submit"
                className="brick-btn brick-btn--sm brick-btn--gold"
                disabled={saving}
              >
                {saving ? '...' : 'Save'}
              </button>
            </div>
          </form>
        )}

        <div className="row-actions" style={{ marginTop: '18px' }}>
          <button type="button" className="brick-btn brick-btn--grass" onClick={onRematch}>
            Play Again
          </button>
          <button type="button" className="brick-btn brick-btn--diamond" onClick={onViewHistory}>
            View History
          </button>
        </div>
      </div>
    </div>
  )
}