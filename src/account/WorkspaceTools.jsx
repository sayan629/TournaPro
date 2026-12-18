import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useResource } from '../live/useResource'
import { Avatar } from './Avatar'

function Icon({ name }) {
  const paths = {
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M16 16l5 5',
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 20h4',
    chevron: 'M6 9l6 6 6-6',
  }
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

function Palette({ links, token, live, close }) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [query])
  const tournaments = useResource(live && search ? '/tournaments?limit=5&q=' + encodeURIComponent(search) : null, token)
  const teams = useResource(live && search ? '/teams?limit=100' : null)
  const pages = useMemo(() => links.filter(([, label]) => label.toLowerCase().includes(query.trim().toLowerCase())), [links, query])
  const matchingTeams = (teams.data?.items || []).filter(team => team.name.toLowerCase().includes(search.toLowerCase())).slice(0, 5)
  return <dialog ref={dialog} className="workspace-palette" aria-label="Search and navigate"
    onCancel={close} onClick={event => { if (event.target === dialog.current) close() }}>
    <div className="palette-input"><Icon name="search" /><input autoFocus type="search" placeholder="Search pages and tournaments"
      aria-label="Search pages and tournaments" value={query} onChange={event => setQuery(event.target.value)} />
      <button type="button" onClick={close} aria-label="Close search">Esc</button></div>
    <div className="palette-results">
      {!!pages.length && <section><h2>Pages</h2>{pages.map(([path, label]) => <Link key={path} to={path} onClick={close}>{label}</Link>)}</section>}
      {live && search && !!tournaments.data?.items?.length && <section><h2>Tournaments</h2>
        {tournaments.data.items.map(item => <Link key={item._id} to={'/tournaments/' + item.slug} onClick={close}>{item.name} · {item.sport}</Link>)}</section>}
      {live && search && !!matchingTeams.length && <section><h2>Teams</h2>
        {matchingTeams.map(item => <Link key={item._id} to={'/team/' + item._id} onClick={close}>{item.name} · {item.sport}</Link>)}</section>}
      {live && search && (tournaments.error || teams.error) && <p role="status">Some search results are unavailable.</p>}
      {live && search && (tournaments.loading || teams.loading) && <p role="status">Searching…</p>}
      {!pages.length && (!live || (search && !tournaments.loading && !teams.loading && !tournaments.data?.items?.length && !matchingTeams.length)) && <p>No matching results.</p>}
    </div>
  </dialog>
}

function NotificationMenu({ token, close }) {
  const result = useResource('/notifications?limit=5', token)
  return <div className="workspace-menu"><strong>Notifications</strong>
    {result.loading ? <p role="status">Loading…</p> : result.error ? <p role="alert">{result.error}</p> :
      result.data?.items?.length ? result.data.items.map(item => <Link key={item._id} onClick={close}
        to={item.match ? '/matches/' + item.match : '/tournaments/' + item.tournament}>
        {item.type.replaceAll('.', ' ').replaceAll('_', ' ')} {!item.readAt && <span className="unread-dot" />}
      </Link>) : <p>No notifications yet.</p>}
    <Link to="/notifications" onClick={close}>View all notifications</Link>
  </div>
}

export function WorkspaceTools({ user, signOut, live, token, links }) {
  const [palette, setPalette] = useState(false)
  const [menu, setMenu] = useState('')
  const container = useRef(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => {
    function keyboard(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setMenu(''); setPalette(true)
      }
      if (event.key === 'Escape') setMenu('')
    }
    function outside(event) { if (!container.current?.contains(event.target)) setMenu('') }
    document.addEventListener('keydown', keyboard)
    document.addEventListener('pointerdown', outside)
    return () => { document.removeEventListener('keydown', keyboard); document.removeEventListener('pointerdown', outside) }
  }, [])
  const close = () => setMenu('')
  const current = links.find(([path]) => pathname === path)?.[1]
  return <>
    <div className="workspace-tools" ref={container}>
      <button className="workspace-search" type="button" aria-label="Search and navigate" onClick={() => { close(); setPalette(true) }}><Icon name="search" /><span>Search</span><kbd>⌘ K</kbd></button>
      {live && <div className="workspace-menu-anchor"><button className="account-topbar-toggle" type="button" aria-label="Notifications menu"
        aria-expanded={menu === 'notifications'} onClick={() => setMenu(menu === 'notifications' ? '' : 'notifications')}><Icon name="bell" /></button>
        {menu === 'notifications' && <NotificationMenu token={token} close={close} />}</div>}
      <div className="workspace-menu-anchor"><button className="workspace-profile" type="button" aria-label="Profile menu"
        aria-expanded={menu === 'profile'} onClick={() => setMenu(menu === 'profile' ? '' : 'profile')}>
        <Avatar src={user.avatar} name={user.name} className="topbar-avatar" /><Icon name="chevron" /></button>
        {menu === 'profile' && <div className="workspace-menu"><strong>{user.name}</strong>
          <Link to="/profile" onClick={close}>My profile</Link><Link to="/settings" onClick={close}>Settings</Link>
          <button type="button" onClick={async () => { close(); try { await signOut() } finally { navigate('/login') } }}>Sign out</button>
        </div>}
      </div>
    </div>
    {palette && <Palette links={links} token={token} live={live} close={() => setPalette(false)} />}
    {current && <span className="sr-only" aria-live="polite">{current}</span>}
  </>
}
