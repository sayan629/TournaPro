import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AccountLayout, Profile } from '../account/AccountPages'
import { AuthScreen } from '../account/AuthScreen'
import { GoogleCallback } from '../account/GoogleSignIn'
import { useSession } from '../account/session'
import { PublicLayout } from '../discovery/PublicLayout'
import { LiveLanding, LiveDiscovery, LiveTournament, PublicTeam, PublicPlayer } from './discovery'
import { Card, Feedback, Loader } from '../components'
import { request } from '../api'
import { LiveProfileEdit, LiveSettings } from './profile'
import { LiveTeams, LiveTeamEditor, LiveTeamDetails } from './teams'
import { LiveOrganizer, LiveWizard, LiveManaged, LiveRegister, LiveRegistrations } from './tournaments'
import { LiveCompetitionIndex, LiveMatch } from './matches'
import { LiveAdminLayout, LiveAdmin, LiveNotifications, LiveDashboard, LiveReports } from './admin'

function Pending() {
  return <div className="account-page"><Card><h1>Page not found</h1><p>Use the navigation to open a TournaPro workspace.</p></Card></div>
}

export default function LiveApp() {
  const session = useSession()
  const { user, loading, error, signIn, signOut } = session
  if (loading) return <div className="account-theme auth-screen"><Loader /></div>
  return <BrowserRouter>
    <Routes>
      <Route element={<PublicLayout user={user} live />}>
        <Route index element={<LiveLanding user={user} />} />
      </Route>
      <Route element={user ? <AccountLayout user={user} signOut={signOut} token={session.token} live /> : <PublicLayout live />}>
        <Route path="/tournaments" element={<LiveDiscovery />} />
        <Route path="/tournaments/:slug" element={<LiveTournament token={session.token} user={user} />} />
        <Route path="/team/:id" element={<PublicTeam user={user} />} />
        <Route path="/players/:id" element={<PublicPlayer user={user} />} />
        <Route path="/matches" element={<LiveCompetitionIndex session={session} />} />
        <Route path="/matches/:id" element={<LiveMatch session={session} />} />
        {["fixtures","standings","bracket","statistics","announcements"].map(path => <Route key={path} path={"/"+path} element={<LiveCompetitionIndex session={session} section={path} heading={path[0].toUpperCase()+path.slice(1)} />} />)}
        <Route element={user ? <Outlet /> : <Navigate to="/login" replace />}>
          <Route path="/teams" element={user && <LiveTeams session={session} />} />
          <Route path="/teams/new" element={user && ["manager","admin"].includes(user.role) ? <LiveTeamEditor session={session} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/teams/:id" element={user && <LiveTeamDetails session={session} />} />
          <Route path="/teams/:id/edit" element={user && <LiveTeamEditor session={session} />} />
          <Route path="/registrations" element={user && <LiveRegistrations session={session} />} />
          <Route path="/tournaments/:slug/register" element={user && <LiveRegister session={session} />} />
          <Route path="/organizer" element={user?.role === 'organizer' ? <LiveOrganizer session={session} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/organizer/tournaments/new" element={user?.role === 'organizer' ? <LiveWizard session={session} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/organizer/tournaments/:slug/edit" element={user?.role === 'organizer' ? <LiveWizard session={session} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/organizer/tournaments/:slug" element={user?.role === 'organizer' ? <LiveManaged session={session} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/organizer/tournaments/:slug/registrations" element={user?.role === 'organizer' ? <LiveRegistrations review session={session} /> : <Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={user && <LiveDashboard session={session} />} />
          <Route path="/reports" element={user && <LiveReports session={session} />} />
          <Route path="/notifications" element={user && <LiveNotifications session={session} />} />
          <Route path="/admin" element={user?.role === 'admin' ? <LiveAdminLayout /> : <Navigate to="/dashboard" replace />}>
            <Route index element={<LiveAdmin session={session} />} />
            {["users","teams","tournaments","reports","audit"].map(section => <Route key={section} path={section} element={<LiveAdmin key={section} session={session} section={section} />} />)}
          </Route>
          <Route path="/profile" element={user && <Profile user={user} />} />
          <Route path="/profile/edit" element={user && <LiveProfileEdit session={session} />} />
          <Route path="/settings" element={user && <LiveSettings session={session} />} />
          <Route path="*" element={<Pending />} />
        </Route>
      </Route>
      <Route path="/login" element={<AuthScreen key="login" live mode="login" onSignIn={signIn} sessionError={error} />} />
      <Route path="/register" element={<AuthScreen key="register" live mode="register" onSignIn={signIn} />} />
      <Route path="/auth/google/callback" element={<GoogleCallback session={session} />} />
      <Route path="/forgot-password" element={<AuthScreen key="forgot" live mode="forgot" onRequestReset={email => request('/auth/forgot-password', { method: 'POST', body: { email } })} />} />
      <Route path="/reset-password" element={<AuthScreen key="reset" live mode="reset" onReset={(token, password) => request('/auth/reset-password', { method: 'POST', body: { token, password } })} />} />
    </Routes>
    {error && user && <Feedback error>{error}</Feedback>}
  </BrowserRouter>
}
