import { useRef, useState } from 'react'

const DEFAULT_FORM = {
  name: '',
  pit_count: 7,
  stones_per_pit: 7,
  p1_color: '#22C55E',
  p2_color: '#3B82F6',
  board_color: '#D97706',
  bot_level: 'smart',
}

export default function PresetManager({
  presets,
  selectedPresetId,
  loading,
  busy,
  onRefresh,
  onSelectPreset,
  onCreate,
  onUpdate,
  onDelete,
}) {
  const formPanelRef = useRef(null)
  const [form, setForm] = useState(DEFAULT_FORM)
  const [editingId, setEditingId] = useState(null)
  const [formError, setFormError] = useState('')

  const isEditing = editingId !== null

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (formError) setFormError('')
  }

  function resetForm() {
    setForm(DEFAULT_FORM)
    setEditingId(null)
    setFormError('')
  }

  function startEdit(preset) {
    setEditingId(preset.id)
    setForm({
      name: preset.name,
      pit_count: preset.pit_count,
      stones_per_pit: preset.stones_per_pit,
      p1_color: preset.p1_color.toUpperCase(),
      p2_color: preset.p2_color.toUpperCase(),
      board_color: preset.board_color.toUpperCase(),
      bot_level: preset.bot_level,
    })
    setFormError('')
    formPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const cleanName = form.name.trim()
    if (!cleanName) {
      setFormError('Please enter a brick tray name.')
      return
    }
    if (cleanName.length > 80) {
      setFormError('Brick tray name must be 80 characters or fewer.')
      return
    }

    const payload = {
      name: cleanName,
      pit_count: Number(form.pit_count),
      stones_per_pit: Number(form.stones_per_pit),
      p1_color: form.p1_color.toUpperCase(),
      p2_color: form.p2_color.toUpperCase(),
      board_color: form.board_color.toUpperCase(),
      bot_level: form.bot_level,
    }

    const ok = isEditing
      ? await onUpdate(editingId, payload)
      : await onCreate(payload)

    if (ok) {
      resetForm()
    }
  }

  async function handleDeleteClick(preset) {
    const extra =
      preset.match_count > 0
        ? `\n\nThis will also delete ${preset.match_count} saved match(es) linked to this tray.`
        : ''
    const confirmed = window.confirm(`Delete "${preset.name}"?${extra}`)
    if (!confirmed) return

    const ok = await onDelete(preset.id)
    if (ok && editingId === preset.id) {
      resetForm()
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="brick-panel brick-panel--gold" ref={formPanelRef}>
        <div className="stud-strip" aria-hidden="true">
          <span className="stud-dot" />
          <span className="stud-dot" />
          <span className="stud-dot" />
          <span className="stud-dot" />
        </div>

        <div className="section-head">
          <div>
            <h2 className="section-title">
              {isEditing ? 'Edit Brick Tray' : 'Build Custom Brick Tray'}
            </h2>
            <p className="muted">
              Saved directly to Supabase PostgreSQL so you can reuse any board setup.
            </p>
          </div>
          {isEditing && (
            <span className="brick-badge brick-badge--purple">Editing #{editingId}</span>
          )}
        </div>

        <div
          className="brick-card-bar"
          style={{
            backgroundColor: form.board_color,
            height: '26px',
            marginBottom: '16px',
          }}
          aria-label="Live tray color preview"
        >
          <span className="stud-dot" style={{ backgroundColor: form.p1_color }} />
          <span className="stud-dot" style={{ backgroundColor: form.p1_color }} />
          <span className="stud-dot" />
          <span className="stud-dot" style={{ backgroundColor: form.p2_color }} />
          <span className="stud-dot" style={{ backgroundColor: form.p2_color }} />
        </div>

        {formError && (
          <div className="alert-block alert-block--error" style={{ marginBottom: '14px' }}>
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="brick-field brick-field--wide">
              <label className="brick-label" htmlFor="preset-name">
                Tray Name
              </label>
              <input
                id="preset-name"
                type="text"
                className="brick-input"
                placeholder="e.g. Raya Gold Edition"
                maxLength={80}
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                disabled={busy}
              />
            </div>

            <div className="brick-field">
              <label className="brick-label" htmlFor="preset-pits">
                Pits Per Side
              </label>
              <select
                id="preset-pits"
                className="brick-select"
                value={form.pit_count}
                onChange={(e) => updateField('pit_count', Number(e.target.value))}
                disabled={busy}
              >
                <option value={5}>5 Pits (Fast)</option>
                <option value={6}>6 Pits (Balanced)</option>
                <option value={7}>7 Pits (Classic)</option>
              </select>
            </div>

            <div className="brick-field">
              <label className="brick-label" htmlFor="preset-stones">
                Cubes Per Pit
              </label>
              <input
                id="preset-stones"
                type="number"
                className="brick-input"
                min={3}
                max={10}
                value={form.stones_per_pit}
                onChange={(e) => updateField('stones_per_pit', Number(e.target.value))}
                disabled={busy}
              />
            </div>

            <div className="brick-field">
              <label className="brick-label" htmlFor="preset-bot">
                Bot Level
              </label>
              <select
                id="preset-bot"
                className="brick-select"
                value={form.bot_level}
                onChange={(e) => updateField('bot_level', e.target.value)}
                disabled={busy}
              >
                <option value="easy">Easy Bot</option>
                <option value="smart">Smart Bot</option>
              </select>
            </div>

            <div className="brick-field">
              <label className="brick-label" htmlFor="preset-board-color">
                Tray Brick Color
              </label>
              <div className="brick-color-wrap">
                <input
                  id="preset-board-color"
                  type="color"
                  className="brick-color"
                  value={form.board_color}
                  onChange={(e) => updateField('board_color', e.target.value)}
                  disabled={busy}
                />
                <span className="brick-color-hex">{form.board_color.toUpperCase()}</span>
              </div>
            </div>

            <div className="brick-field">
              <label className="brick-label" htmlFor="preset-p1-color">
                Player 1 Cube Color
              </label>
              <div className="brick-color-wrap">
                <input
                  id="preset-p1-color"
                  type="color"
                  className="brick-color"
                  value={form.p1_color}
                  onChange={(e) => updateField('p1_color', e.target.value)}
                  disabled={busy}
                />
                <span className="brick-color-hex">{form.p1_color.toUpperCase()}</span>
              </div>
            </div>

            <div className="brick-field">
              <label className="brick-label" htmlFor="preset-p2-color">
                Player 2 / Bot Color
              </label>
              <div className="brick-color-wrap">
                <input
                  id="preset-p2-color"
                  type="color"
                  className="brick-color"
                  value={form.p2_color}
                  onChange={(e) => updateField('p2_color', e.target.value)}
                  disabled={busy}
                />
                <span className="brick-color-hex">{form.p2_color.toUpperCase()}</span>
              </div>
            </div>
          </div>

          <div className="row-actions" style={{ marginTop: '16px' }}>
            <button type="submit" className="brick-btn brick-btn--grass" disabled={busy}>
              {busy ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Tray'}
            </button>
            {isEditing && (
              <button
                type="button"
                className="brick-btn"
                onClick={resetForm}
                disabled={busy}
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="brick-panel brick-panel--sky">
        <div className="section-head">
          <div>
            <h2 className="section-title">Saved Brick Trays ({presets.length})</h2>
            <p className="muted">Pick a tray to play, edit colors/rules, or delete it.</p>
          </div>
          <button
            type="button"
            className="brick-btn brick-btn--sm brick-btn--diamond"
            onClick={onRefresh}
            disabled={busy || loading}
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {loading && presets.length === 0 ? (
          <div className="empty-block">Loading brick trays from Supabase...</div>
        ) : presets.length === 0 ? (
          <div className="empty-block">
            No brick trays yet. Create your first custom tray above!
          </div>
        ) : (
          <div className="grid-cards">
            {presets.map((preset) => {
              const isSelected = preset.id === selectedPresetId
              return (
                <article
                  key={preset.id}
                  className={`brick-card ${isSelected ? 'brick-card--selected' : ''}`}
                >
                  <div
                    className="brick-card-bar"
                    style={{ backgroundColor: preset.board_color }}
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
                      alignItems: 'flex-start',
                      gap: '8px',
                    }}
                  >
                    <h3 className="brick-card-title">{preset.name}</h3>
                    {isSelected && (
                      <span className="brick-badge brick-badge--gold">Active</span>
                    )}
                  </div>

                  <div className="meta-row">
                    <span className="brick-badge brick-badge--grass">
                      {preset.pit_count} pits
                    </span>
                    <span className="brick-badge brick-badge--sky">
                      {preset.stones_per_pit} cubes
                    </span>
                    <span className="brick-badge brick-badge--purple">
                      {preset.bot_level === 'smart' ? 'Smart Bot' : 'Easy Bot'}
                    </span>
                    <span className="brick-badge">
                      {preset.match_count} {preset.match_count === 1 ? 'match' : 'matches'}
                    </span>
                  </div>

                  <div className="meta-row">
                    <span className="brick-badge">
                      <span
                        className="color-swatch"
                        style={{ backgroundColor: preset.p1_color }}
                      />
                      P1
                    </span>
                    <span className="brick-badge">
                      <span
                        className="color-swatch"
                        style={{ backgroundColor: preset.p2_color }}
                      />
                      P2/Bot
                    </span>
                  </div>

                  <div className="row-actions">
                    <button
                      type="button"
                      className="brick-btn brick-btn--sm brick-btn--grass"
                      onClick={() => onSelectPreset(preset)}
                      disabled={busy}
                    >
                      Use Tray
                    </button>
                    <button
                      type="button"
                      className="brick-btn brick-btn--sm brick-btn--orange"
                      onClick={() => startEdit(preset)}
                      disabled={busy}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="brick-btn brick-btn--sm brick-btn--red"
                      onClick={() => handleDeleteClick(preset)}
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
    </div>
  )
}