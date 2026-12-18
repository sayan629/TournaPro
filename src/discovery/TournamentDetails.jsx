import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Table } from '../components'
import { displayDate } from './tournaments'
import { registrationIssue } from '../management/registrationData'

const sections = ['Standings', 'Fixtures & results', 'Participants', 'Rules & announcements']

function DetailPanel({ event, section }) {
  if (section === 0) return event.standings ?
    <Table columns={['Team', 'Won', 'Drawn', 'Points']} rows={event.standings} /> :
    <EmptyState title="Standings unavailable">No standings have been published for this preview.</EmptyState>
  if (section === 1) return (
    <div className="detail-lists">
      {event.fixtures && <div><h3>Upcoming fixtures</h3><Table columns={['Match', 'Date']} rows={event.fixtures.map(([match, date]) => [match, displayDate(date)])} /></div>}
      {event.results && <div><h3>Results</h3><Table columns={['Match', 'Score']} rows={event.results} /></div>}
      {!event.fixtures && !event.results && <EmptyState title="No fixtures or results">This tournament has no published matches in the preview.</EmptyState>}
    </div>
  )
  if (section === 2) return event.participants ?
    <ul className="detail-participants">{event.participants.map(team => <li key={team}>{team}</li>)}</ul> :
    <EmptyState title="No participants listed">A participant list is unavailable for this tournament.</EmptyState>
  return <div className="detail-lists"><div><h3>Rules</h3><p>{event.rules || 'No rules have been published for this preview.'}</p></div>
    <div><h3>Announcements</h3><p>{event.announcement || 'No announcements yet.'}</p></div></div>
}

function TournamentView({ event, user }) {
  const [section, setSection] = useState(event.standings || (!event.fixtures && !event.results) ? 0 : 1)
  const [share, setShare] = useState('')
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setShare('Tournament link copied.')
    } catch {
      setShare('Copy the URL from your address bar to share this tournament.')
    }
  }
  return (
    <>
      <div className="public-hero">
        <div className={'public-wrap hero-grid detail-hero' + (event.image ? '' : ' detail-no-image')}>
          <div>
            <Link to="/tournaments">← Explore tournaments</Link>
            <div className="tournament-meta"><span>{event.sport} · {event.format}</span><Badge>{event.status}</Badge><span>Demo tournament</span></div>
            <h1>{event.name}</h1>
            <p>{event.description}</p>
            <dl className="tournament-facts">
              <div><dt>Organizer</dt><dd>{event.organizer}</dd></div>
              <div><dt>Venue</dt><dd>{event.venue} · {event.location}</dd></div>
              <div><dt>Dates</dt><dd>{displayDate(event.start)}{event.end && ' – ' + displayDate(event.end)}</dd></div>
              {event.closes && <div><dt>Registration</dt><dd>{(event.participants?.length || 0)} of {event.capacity} demo places filled · Closes {displayDate(event.closes)}</dd></div>}
            </dl>
            <div className="account-actions">
              {!registrationIssue(event) && <Link className="button animate-pop" to={user ? '/tournaments/' + event.slug + '/register' : '/login'}
                state={{ registrationSlug: event.slug }}>{user ? 'Register ' + event.entryType.toLowerCase() : 'Sign in to register'}</Link>}
              <Link className="button animate-pop secondary" to={'/fixtures?tournament=' + event.slug}>View fixtures</Link>
              {['Round robin', 'Group stage and knockout'].includes(event.format) && <Link className="button animate-pop secondary" to={'/standings?tournament=' + event.slug}>League standings</Link>}
              {event.slug === 'valorant-spike-series' && <Link className="button animate-pop secondary" to="/bracket">Knockout bracket</Link>}
              <Button secondary onClick={copyLink}>Copy tournament link</Button>
            </div>
            {share && <Feedback>{share}</Feedback>}
          </div>
          {event.image && <img className="detail-banner" src={event.image} alt="" />}
        </div>
      </div>
      <section className="public-wrap public-section animate-in">
        <div className="detail-navigation" role="group" aria-label="Tournament details">
          {sections.map((label, index) => <Button key={label} secondary={section !== index} aria-pressed={section === index} onClick={() => setSection(index)}>{label}</Button>)}
        </div>
        <div className="detail-grid">
          <Card><h2>{sections[section]}</h2><DetailPanel event={event} section={section} /></Card>
          {section === 3 ? <Card><h2>Tournament overview</h2><p>{event.description}</p></Card> :
            <Card><h2>Announcements</h2>{event.announcement && <p>{event.announcement}</p>}<Link to={'/announcements?tournament=' + event.slug}>Browse announcements</Link></Card>}
        </div>
      </section>
    </>
  )
}

export function TournamentDetails({ tournaments, user }) {
  const { slug } = useParams()
  const event = tournaments.find(item => item.slug === slug)
  if (event) return <TournamentView key={event.slug} event={event} user={user} />
  return <div className="public-wrap public-section"><h1>Tournament not found</h1><p>Check the address or browse the tournament catalog.</p><Link to="/tournaments">Explore tournaments</Link></div>
}
