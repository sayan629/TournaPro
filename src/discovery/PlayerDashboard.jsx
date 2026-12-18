import { Link } from 'react-router-dom'
import { Badge, Card, Table } from '../components'
import { roles } from '../account/roles'
import { TournamentCard } from './TournamentCard'
import { displayDate, tournaments } from './tournaments'
import './dashboard.css'

const cricket = tournaments.find(event => event.slug === 'metro-premier-t20-cup')
const football = tournaments.find(event => event.slug === 'city-super-league-2026')
const overview = [cricket, football, tournaments.find(event => event.slug === 'valorant-spike-series')]

export function PlayerDashboard({ user, visibleEvents }) {
  return (
    <div className="account-page player-dashboard">
      <h1>{roles[user.role]} dashboard</h1>
      <Card className="dashboard-welcome">
        <div><Badge>DEMO OVERVIEW</Badge><h2>Welcome, {user.name}</h2><p>Browse sample tournaments, upcoming fixtures, and recent results.</p></div>
        <Link className="button animate-pop" to="/tournaments">Browse tournaments</Link>
      </Card>
      <section className="animate-in" aria-labelledby="overview-title">
        <h2 id="overview-title">Tournament overview</h2>
        <div className="tournament-grid">
          {overview.filter(event => visibleEvents.some(item => item.slug === event.slug)).map(event => <TournamentCard key={event.slug} event={event} heading="h3" />)}
        </div>
      </section>
      <div className="dashboard-matches">
        {visibleEvents.some(item => item.slug === cricket.slug) && <Card>
          <h2>Upcoming matches</h2>
          <p><Link to={'/tournaments/' + cricket.slug}>{cricket.name}</Link></p>
          <Table columns={['Match', 'Date']} rows={cricket.fixtures.map(([match, date]) => [match, displayDate(date)])} />
        </Card>}
        {visibleEvents.some(item => item.slug === football.slug) && <Card>
          <h2>Recent results</h2>
          <p><Link to={'/tournaments/' + football.slug}>{football.name}</Link></p>
          <Table columns={['Match', 'Score']} rows={football.results.slice(-2).reverse()} />
        </Card>}
      </div>
    </div>
  )
}
