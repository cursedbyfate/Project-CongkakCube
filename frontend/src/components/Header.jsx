const NAV_ITEMS = [
  { id: 'play', label: 'Play', tone: 'brick-btn--grass' },
  { id: 'presets', label: 'Brick Trays', tone: 'brick-btn--gold' },
  { id: 'history', label: 'History', tone: 'brick-btn--diamond' },
]

export default function Header({ activeTab, onChangeTab }) {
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
          <p className="brand-sub">Classic SEA Board Game • Brick Edition</p>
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
      </nav>
    </header>
  )
}