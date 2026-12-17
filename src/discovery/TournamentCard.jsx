import { Link } from 'react-router-dom'
import { Badge, Card } from '../components'
import { displayDate, sports } from './tournaments'

export function TournamentCard({ event, heading: Heading = 'h2' }) {
  const accent = sports.find(([name]) => name === event.sport)[1]
  return (
    <Card className="tournament-card">
      {event.image ? <img src={event.image} alt="" loading="lazy" /> :
        <div className="tournament-sport-cover" style={{ '--sport': accent }} aria-hidden="true">{event.sport}</div>}
      <div className="tournament-card-body">
        <div className="tournament-meta"><span style={{ color: accent }}>{event.sport}</span><Badge>{event.status}</Badge></div>
        <Heading><Link to={'/tournaments/' + event.slug}>{event.name}</Link></Heading>
        <p>{event.location} · <time dateTime={event.start}>{displayDate(event.start)}</time></p>
        <p>{event.format}</p>
      </div>
    </Card>
  )
}
