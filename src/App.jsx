import { useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, Link } from 'react-router-dom'
import { Badge, Button, Card, Feedback, Input, Modal, Table } from './components'
import './App.css'
import { AuthScreen } from './account/AuthScreen'
import { AccountLayout, EditProfile, Profile, Settings } from './account/AccountPages'
import './account/account.css'
import { Landing } from './discovery/Landing'
import { PublicLayout } from './discovery/PublicLayout'
import { Discovery } from './discovery/Discovery'
import { TournamentDetails } from './discovery/TournamentDetails'
import { PlayerDashboard } from './discovery/PlayerDashboard'
import { MyTeams, TeamDetails, TeamForm } from './management/Teams'
import { demoTeams } from './management/teamData'
import { managedSeed } from './management/tournamentData'
import { ManagedTournament, TournamentManagement, TournamentWizard } from './management/TournamentManagement'
import { tournaments } from './discovery/tournaments'
import { MyRegistrations, RegisterTournament, RegistrationReview } from './management/Registrations'
import { demoRegistrations } from './management/registrationData'
import { Fixtures, MatchDetails } from './competition/Fixtures'
import { MatchCentre, ScorePanel } from './competition/MatchCentre'
import { Bracket, Standings, Statistics } from './competition/CompetitionResults'
import { canManageFixture, demoFixtures } from './competition/fixtureData'
import { AnnouncementDetails, Announcements, Notifications } from './communications/Communications'
import { demoAnnouncements, demoNotices, makeNotice } from './communications/messageData'
import { emailKey } from './management/teamData'
import { AdminLayout, AdminOverview, AdminReports, AdminTournaments, AdminUsers, AuditLog } from './admin/Admin'
import { demoAccounts, demoAudit, demoModeration, demoReports } from './admin/adminData'
const areas = [['/workspace', 'Workspace', '◫'], ['/tournaments', 'Tournaments', '⚑'], ['/teams', 'Teams', '♧'], ['/fixtures', 'Fixtures', '▦'], ['/standings', 'Standings', '≡'], ['/notifications', 'Notifications', '◉'], ['/organizer', 'Organizer', '◇'], ['/admin', 'Administration', '⊞'], ['/profile', 'Profile & settings', '○']]
function Foundation() {
 const [open,setOpen] = useState(false)
 return <><div className="eyebrow">YOUR TOURNAMENT WORKSPACE</div><div className="page-heading"><div><h1>Every sport.<br/>One starting line.</h1><p>The foundation for your next tournament, from first entry to final whistle.</p></div><span className="edition">FOUNDATION<br/><strong>01 / 10</strong></span></div><Card className="feature"><div><Badge>PHASE 1 · FRONTEND FOUNDATION</Badge><h2>A place for the whole competition.</h2><p>Navigation, shared components, and responsive layouts are ready to explore. Tournament operations arrive in later phases.</p><Link className="button animate-pop light" to="/tournaments">Explore the workspace <span>↗</span></Link></div><div className="court" aria-hidden="true"><div className="court-line"/><span className="court-circle"/><b>TP</b></div></Card><div className="section-heading"><h2>Built for your game</h2><span>6 supported sports · planned</span></div><div className="sports">{['Cricket','Football','Badminton','Basketball','Volleyball','Esports'].map((s,i)=><div key={s}><span className="sport-number">0{i+1}</span><strong>{s}</strong><span>↗</span></div>)}</div><div className="bottom-grid"><Card><div className="section-heading"><h2>Workspace map</h2><Badge>PREVIEW</Badge></div><Table columns={['Area','Purpose','Status']} rows={[[<Link key="teams" to="/teams">Teams</Link>,'Rosters & memberships','Planned'],[<Link key="fixtures" to="/fixtures">Fixtures</Link>,'Schedules & match centre','Planned'],[<Link key="standings" to="/standings">Standings</Link>,'Results & progression','Planned']]}/></Card><Card><h2>Interface essentials</h2><p>Try the shared controls used throughout TournaPro.</p><Input id="preview-name" label="Preview tournament name" placeholder="e.g. Campus Cup"/><Button onClick={()=>setOpen(true)}>Open component preview</Button></Card></div><Modal open={open} onClose={()=>setOpen(false)} title="Component preview"><Feedback>This is a local interface preview. No data is submitted.</Feedback></Modal></>
}
function Placeholder({ title }) { return <><div className="eyebrow">WORKSPACE / {title.toUpperCase()}</div><h1>{title}</h1><Card><Badge>PLANNED AREA</Badge><h2>Your {title.toLowerCase()} workspace starts here.</h2><p>This route is part of the frontend foundation. Its product workflows will be implemented in the approved later phase.</p><Link className="button animate-pop" to="/workspace">Return to workspace</Link></Card></> }
function FoundationShell({ user }){ const [menu,setMenu]=useState(false); return <><a className="skip" href="#main">Skip to content</a><aside id="mobile-nav" className={menu?'sidebar expanded':'sidebar'}><Link to="/" className="brand"><img src="/logo.png" alt="" width="48" height="32" />TournaPro</Link><div className="workspace-label">PLATFORM WORKSPACE</div><nav aria-label="Main navigation">{areas.filter(([path]) => path !== '/organizer' && path !== '/admin' && (user || !['/profile','/notifications'].includes(path))).map(([path,label,icon])=><NavLink end={path==='/workspace'} key={path} to={path} onClick={()=>setMenu(false)}><span aria-hidden="true">{icon}</span>{label}</NavLink>)}<Link to={user ? "/dashboard" : "/login"}>{user ? "Dashboard" : "Sign in"}</Link></nav><div className="sidebar-footer"><span className="status-dot"/> Frontend preview<p>{user ? user.name : "Guest / Spectator"}</p></div></aside><div className="app"><header><span className="breadcrumb">TournaPro <span>/</span> Workspace</span><button className="menu-toggle animate-pop" aria-expanded={menu} aria-controls="mobile-nav" onClick={()=>setMenu(!menu)}>Menu</button><span className="preview-label">DEVELOPMENT PREVIEW</span></header><main id="main" tabIndex="-1"><Routes><Route path="/workspace" element={<Foundation/>}/>{areas.slice(1).map(([path,title])=><Route key={path} path={`${path}/*`} element={<Placeholder title={title}/>}/>)}{['registrations','announcements','matches','reports'].map(p=><Route key={p} path={`/${p}/*`} element={<Placeholder title={p[0].toUpperCase()+p.slice(1)}/>}/>)}<Route path="*" element={<Placeholder title="Page not found"/>}/></Routes><footer>TournaPro <span>Phase 1 · Interface foundation · No live tournament data</span></footer></main></div></> }




export default function App() {
  const [user, setUser] = useState(null)
  const [accounts, setAccounts] = useState(demoAccounts)
  const [moderation, setModeration] = useState(demoModeration)
  const [reports, setReports] = useState(demoReports)
  const [audit, setAudit] = useState(demoAudit)
  const [teams, setTeams] = useState(demoTeams)
  const [events, setEvents] = useState(managedSeed)
  const [registrations, setRegistrations] = useState(demoRegistrations)
  const [fixtures, setFixtures] = useState(demoFixtures)
  const [announcements, setAnnouncements] = useState(demoAnnouncements)
  const [notices, setNotices] = useState(demoNotices)
  const [bracketDecisions, setBracketDecisions] = useState({})
  const allEvents = [...tournaments.filter(item => !events.some(event => event.slug === item.slug)), ...events]
  const publicEvents = [
    ...tournaments.filter(item => !events.some(event => event.slug === item.slug)),
    ...events.filter(event => event.visibility === 'Public' && event.status !== 'Draft').map(event => ({
      ...event, participants: [...(event.participants || []), ...registrations.filter(item => item.slug === event.slug && item.status === 'Approved').map(item => item.title)],
    })),
  ].filter(event => moderation[event.slug] !== 'Hidden')
  const competitionEvents = [...publicEvents, ...events.filter(event =>
    moderation[event.slug] !== 'Hidden' && !publicEvents.some(item => item.slug === event.slug) && canManageFixture(user, event)
  )]
  const [resetRequested, setResetRequested] = useState(false)
  const [notice, setNotice] = useState('')

  function update(fields, message = 'Profile saved for this demo session.') {
    setUser(current => ({ ...current, ...fields }))
    setNotice(message)
  }

  function signIn(account) {
    const email = emailKey(account.email)
    if (accounts.some(item => item.email === email && item.status === 'Suspended')) return false
    setUser({ ...account, email })
    setAccounts(current => current.some(item => item.email === email) ? current :
      [...current, { email, name: account.name, role: account.role, status: 'Active' }])
    return true
  }

  function auditChange(action, target, reason = '') {
    if (!user) return
    const entry = { id: crypto.randomUUID(), actor: user.name, action, target, reason, date: new Date().toISOString().slice(0, 10) }
    setAudit(current => [entry, ...current])
  }

  function administerAccount(item, reason) {
    if (user?.role !== 'admin' || accounts.some(account => account.email === item.id && account.role === 'admin')) return
    setAccounts(current => current.map(account => account.email === item.id ? { ...account, status: item.status } : account))
    auditChange(item.action, item.target, reason)
  }

  function moderateTournament(item, reason) {
    if (user?.role !== 'admin') return
    setModeration(current => ({ ...current, [item.id]: item.status }))
    auditChange(item.action, item.target, reason)
  }

  function decideReport(item, reason) {
    if (user?.role !== 'admin') return
    setReports(current => current.map(report => report.id === item.id ? { ...report, status: item.status, reason } : report))
    auditChange(item.action, item.target, reason)
  }

  function addNotice(fields) {
    const next = makeNotice(fields)
    setNotices(current => [next, ...current])
  }

  function markNotices(ids, read) {
    const email = emailKey(user.email)
    setNotices(current => current.map(item => ids.includes(item.id) ?
      { ...item, readBy: read ? [...new Set([...item.readBy, email])] : item.readBy.filter(value => value !== email) } : item))
  }

  function publishAnnouncement(fields) {
    const event = competitionEvents.find(item => item.slug === fields.slug)
    if (!canManageFixture(user, event)) return
    const item = { ...fields, id: crypto.randomUUID(), date: new Date().toISOString().slice(0, 10), author: user.name }
    setAnnouncements(current => [item, ...current])
    if (publicEvents.some(entry => entry.slug === fields.slug)) addNotice({
      title: item.title, category: 'Announcement', body: event.name, href: '/announcements/' + item.id,
    })
  }

  function saveTeam(team) {
    const previous = teams.find(item => item.id === team.id)
    for (const item of team.membership) {
      const old = previous?.membership.find(entry => entry.email === item.email && entry.type === item.type)
      if (old?.status === item.status) continue
      if (item.status === 'Pending' && item.type === 'Invitation') addNotice({
        to: item.email, title: team.name + ' invited you', body: 'Open My Teams to respond.', category: 'Teams', href: '/teams',
      })
      if (item.type === 'Request') addNotice({
        to: item.status === 'Pending' ? team.owner : item.email, title: 'Membership request · ' + item.status,
        category: 'Teams', body: team.name, href: item.status === 'Pending' ? '/teams/' + team.id : '/teams',
      })
    }
    setTeams(current => current.some(item => item.id === team.id) ?
      current.map(item => item.id === team.id ? team : item) : [...current, team])
  }

  function saveEvent(event) {
    const before = events.find(item => item.slug === event.slug)
    if (before?.status !== event.status) auditChange('Tournament · ' + event.status, event.name)
    setEvents(current => current.some(item => item.slug === event.slug) ?
      current.map(item => item.slug === event.slug ? event : item) : [...current, event])
  }

  function saveRegistration(registration) {
    const before = registrations.find(item => item.id === registration.id)
    const event = events.find(item => item.slug === registration.slug)
    if (event && before?.status !== registration.status) {
      addNotice({ to: registration.owner, category: 'Registration', title: 'Registration · ' + registration.status,
        body: event.name, href: '/registrations' })
      if (!before) addNotice({ to: event.owner, category: 'Registration', title: 'Registration awaiting review',
        body: registration.title + ' · ' + event.name, href: '/organizer/tournaments/' + event.slug + '/registrations' })
    }
    setRegistrations(current => current.some(item => item.id === registration.id) ?
      current.map(item => item.id === registration.id ? registration : item) : [...current, registration])
  }

  function saveFixture(fixture) {
    const before = fixtures.find(item => item.id === fixture.id)
    const publicMatch = publicEvents.some(event => event.slug === fixture.slug)
    const scoreUpdate = fixture.scoreHistory?.at(-1)
    if (scoreUpdate && fixture.scoreHistory !== before?.scoreHistory) auditChange(
      before?.status === 'Completed' ? 'Score corrected' : 'Score update · ' + fixture.status,
      fixture.sides.join(' vs '), scoreUpdate.reason
    )
    if (fixture.scheduleNote && fixture.scheduleNote !== before?.scheduleNote) auditChange(
      fixture.status === 'Cancelled' ? 'Match cancelled' : 'Match rescheduled', fixture.sides.join(' vs '), fixture.scheduleNote
    )
    if ((!before || before.start !== fixture.start || before.venue !== fixture.venue || before.status !== fixture.status ||
        before.score !== fixture.score) && publicMatch) addNotice({
      title: !before ? 'Fixture scheduled' : fixture.status === 'Completed' ? 'Result published' :
        fixture.status === 'Cancelled' ? 'Match cancelled' : before.start !== fixture.start || before.venue !== fixture.venue ? 'Match rescheduled' : 'Match updated',
      category: 'Matches', body: fixture.sides.join(' vs '), href: '/matches/' + fixture.id,
    })
    setFixtures(current => current.some(item => item.id === fixture.id) ?
      current.map(item => item.id === fixture.id ? fixture : item) : [...current, fixture])
  }

  function signOut() {
    setUser(null)
    setNotice('')
    setResetRequested(false)
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout user={user} />}>
          <Route index element={<Landing user={user} visibleEvents={publicEvents} />} />
          <Route path="/announcements" element={<Announcements user={user} events={competitionEvents} announcements={announcements} publish={publishAnnouncement} />} />
          <Route path="/announcements/:id" element={<AnnouncementDetails events={competitionEvents} announcements={announcements} />} />
          <Route path="/fixtures" element={<Fixtures events={competitionEvents} fixtures={fixtures} user={user} saveFixture={saveFixture} />} />
          <Route path="/bracket" element={<Bracket events={competitionEvents} fixtures={fixtures} user={user} decisions={bracketDecisions} setDecisions={setBracketDecisions} />} />
          <Route path="/standings" element={<Standings events={competitionEvents} fixtures={fixtures} />} />
          <Route path="/statistics" element={<Statistics events={competitionEvents} fixtures={fixtures} />} />
          <Route path="/matches" element={<MatchCentre events={competitionEvents} fixtures={fixtures} />} />
          <Route path="/matches/:id" element={<MatchDetails events={competitionEvents} fixtures={fixtures} user={user} saveFixture={saveFixture}
            renderScore={(fixture, event, writable) => <ScorePanel key={fixture.id} fixture={fixture} event={event} writable={writable} save={saveFixture} />} />} />
          <Route path="/tournaments" element={<Discovery tournaments={publicEvents} />} />
          <Route path="/tournaments/:slug" element={<TournamentDetails tournaments={publicEvents} user={user} />} />
        </Route>
        <Route path="/login" element={<AuthScreen key="login" mode="login" onSignIn={signIn} />} />
        <Route path="/register" element={<AuthScreen key="register" mode="register" onSignIn={signIn} />} />
        <Route path="/forgot-password" element={<AuthScreen key="forgot" mode="forgot" onRequestReset={() => setResetRequested(true)} />} />
        <Route path="/reset-password" element={resetRequested
          ? <AuthScreen key="reset" mode="reset" />
          : <Navigate to="/forgot-password" replace />} />
        <Route element={user ? <AccountLayout user={user} signOut={signOut} /> : <Navigate to="/login" replace />}>
          <Route path="/notifications" element={user && <Notifications user={user} notices={notices} mark={markNotices} />} />
          <Route path="/dashboard" element={user && <PlayerDashboard user={user} visibleEvents={publicEvents} />} />
          <Route path="/registrations" element={user && <MyRegistrations user={user} events={events} registrations={registrations} saveRegistration={saveRegistration} />} />
          <Route path="/tournaments/:slug/register" element={user && <RegisterTournament user={user} events={events.filter(event => moderation[event.slug] !== 'Hidden')} teams={teams} registrations={registrations} saveRegistration={saveRegistration} />} />
          <Route path="/organizer/tournaments/:slug/registrations" element={user?.role === 'organizer' ? <RegistrationReview user={user} events={events} registrations={registrations} saveRegistration={saveRegistration} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/teams" element={user && <MyTeams user={user} teams={teams} saveTeam={saveTeam} />} />
          <Route path="/teams/new" element={user && <TeamForm user={user} teams={teams} saveTeam={saveTeam} />} />
          <Route path="/teams/:id" element={user && <TeamDetails user={user} teams={teams} saveTeam={saveTeam} />} />
          <Route path="/teams/:id/edit" element={user && <TeamForm user={user} teams={teams} saveTeam={saveTeam} />} />
          <Route path="/profile" element={user && <Profile user={user} />} />
          <Route path="/profile/edit" element={user && <EditProfile user={user} update={update} />} />
          <Route path="/settings" element={user && <Settings user={user} update={update} />} />
          <Route path="/organizer" element={user?.role === 'organizer' ? <TournamentManagement user={user} events={events} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/organizer/tournaments/new" element={user?.role === 'organizer' ? <TournamentWizard user={user} events={events} saveEvent={saveEvent} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/organizer/tournaments/:slug/edit" element={user?.role === 'organizer' ? <TournamentWizard user={user} events={events} saveEvent={saveEvent} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/organizer/tournaments/:slug" element={user?.role === 'organizer' ? <ManagedTournament user={user} events={events} saveEvent={saveEvent} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/admin" element={user?.role === 'admin' ? <AdminLayout /> : <Navigate to="/dashboard" replace />}>
            <Route index element={<AdminOverview accounts={accounts} events={allEvents.filter(event => moderation[event.slug] !== 'Hidden')} teams={teams} reports={reports} audit={audit} />} />
            <Route path="users" element={user && <AdminUsers accounts={accounts} user={user} change={administerAccount} />} />
            <Route path="tournaments" element={<AdminTournaments events={allEvents} moderation={moderation} change={moderateTournament} />} />
            <Route path="reports" element={<AdminReports reports={reports} change={decideReport} />} />
            <Route path="audit" element={<AuditLog audit={audit} />} />
          </Route>
        </Route>
        <Route path="*" element={<FoundationShell user={user} />} />
      </Routes>
      {user && notice && <div className="account-theme account-toast"><Feedback>{notice}</Feedback>
        <Button secondary onClick={() => setNotice('')}>Dismiss</Button></div>}
    </BrowserRouter>
  )
}
