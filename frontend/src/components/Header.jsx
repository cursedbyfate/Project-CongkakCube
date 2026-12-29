const NAV_ITEMS = [
  { id: 'play', label: 'Play', tone: 'brick-btn--grass' },
  { id: 'presets', label: 'Brick Trays', tone: 'brick-btn--gold' },
  { id: 'history', label: 'History', tone: 'brick-btn--diamond' },
]

export default function Header({
  activeTab,
  onChangeTab,
  soundOn = true,
  onToggleSound,
}) {
  return (
    <header className="topbar">
      <div className="brand-block">
        <div className="brand-cube" aria-hidden="true">
          <span className="stud-dot" />
          <span className="stud-dot" />
          <span className="stud-dot" />
          <span className="stud-dot" />
        </div>
        <div>
          <h1 className="brand-title">CongkakCube</h1>
        </div>
      </div>

      <nav className="nav-group" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`brick-btn ${isActive ? 'brick-btn--active' : item.tone}`}
            >
              {item.label}
            </button>
          )
        })}

        <button
          type="button"
          onClick={onToggleSound}
          aria-pressed={soundOn}
          className={`brick-btn sound-btn ${soundOn ? 'sound-btn--on' : 'sound-btn--off'}`}
          title={soundOn ? 'Mute game sounds' : 'Enable game sounds'}
        >
          {soundOn ? '🔊 Sound On' : '🔇 Sound Off'}
        </button>
      </nav>
    </header>
  )
}