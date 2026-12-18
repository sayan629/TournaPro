import { Link } from 'react-router-dom'

const highlights = [
  ['Organize Tournaments', 'M4 5h7v5H4z M13 9h7v5h-7z M4 15h7v5H4z M11 7h3v4 M11 17h3v-3'],
  ['Manage Teams & Players', 'M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 8 M20 20v-2a4 4 0 0 0-3-4'],
  ['Track Live Matches', 'M3 12h4l3-7 4 14 3-7h4'],
  ['Automated Brackets & Results', 'M4 4v6h7 M4 14v6h7 M11 7v10 M11 12h9 M17 9l3 3-3 3'],
]

export function AuthBrand() {
  return <aside className="auth-brand-panel" aria-label="About TournaPro">
    <div className="auth-brand-inner">
      <Link to="/" className="auth-brand-logo" aria-label="TournaPro home">
        <img src="/logo.png" alt="" width="54" height="38" /><span>TournaPro</span>
      </Link>
      <div className="auth-brand-intro">
        <svg className="auth-bracket-art" viewBox="0 0 120 70" fill="none" aria-hidden="true">
          <path d="M2 4h28v20H2m28-10h25v21H30m-28 8h28v20H2m28-10h25V35h27m0 0h30" />
          <circle cx="112" cy="35" r="3" />
        </svg>
        <div className="auth-brand-kicker"><span aria-hidden="true" /> TOURNAMENT PLATFORM</div>
        <h2>ENTER THE <span>ARENA</span></h2>
        <p>Create, manage, and experience tournaments across sports and games.</p>
      </div>
      <div className="auth-arena-image">
        <img src="/auth-background.png" alt="" />
      </div>
      <ul className="auth-highlights">
        {highlights.map(([label, path]) => <li key={label}>
          <span className="auth-highlight-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg></span>
          {label}
        </li>)}
      </ul>
    </div>
  </aside>
}
