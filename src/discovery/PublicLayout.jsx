import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import './public.css'

export function PublicLayout({ user, live }) {
  const { pathname } = useLocation()
  useEffect(() => { document.scrollingElement?.scrollTo?.(0, 0) }, [pathname])

  return (
    <div className="account-theme public-site">
      <a className="skip" href="#main">Skip to content</a>
      <header className="public-header">
        <div className="public-wrap">
          <Link className="account-brand" to="/"><img src="/logo.png" width="48" height="32" alt="" />TournaPro</Link>
          <nav aria-label="Public navigation">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/tournaments">Explore tournaments</NavLink>
            <NavLink to="/matches">Match centre</NavLink>
          </nav>
          {user ? <Link className="button animate-pop" to="/dashboard">Dashboard</Link> :
            <div className="public-actions"><Link to="/login">Sign in</Link><Link className="button animate-pop" to="/register">Get started</Link></div>}
        </div>
      </header>
      <main id="main" tabIndex={-1}><Outlet /></main>
      <footer className="public-wrap"><strong>TournaPro</strong><span>{live ? "Tournament management" : "Frontend preview · Demo tournament data"}</span>{!live && <Link to="/workspace">Workspace preview</Link>}</footer>
    </div>
  )
}
