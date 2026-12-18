import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Input, Table } from '../components'
import { approvedCount, duplicateEntry, entryDraft, registrationIssue } from './registrationData'
import { emailKey, managesTeam } from './teamData'

export function RegisterTournament({ user, events, registrations, teams, saveRegistration }) {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const event = events.find(item => item.slug === slug)
  const issue = registrationIssue(event)
  const teamEntry = event?.entryType === 'Team'
  const ownTeams = teamEntry ? teams.filter(team => managesTeam(user, team) && team.sport === event.sport) : []

  function submit(eventSubmit) {
    eventSubmit.preventDefault()
    const fields = new FormData(eventSubmit.currentTarget)
    const team = ownTeams.find(item => item.id === fields.get('team'))
    const entry = entryDraft(event, user, team, fields)
    if (teamEntry && (!team || team.roster.length < +event.minRoster || team.roster.length > +event.maxRoster)) {
      setError('Choose a team with a roster within the tournament limits.')
      return
    }
    if (!teamEntry && entry.roster.some(member => !member.name)) { setError('Enter the name of each participant.'); return }
    if (entry.partnerEmail === entry.owner) { setError('The partner must use a different email address.'); return }
    if (teamEntry && event.participants?.some(name => name.toLowerCase() === team.name.toLowerCase())) {
      setError('This team is already approved for the tournament.')
      return
    }
    if (duplicateEntry(registrations, entry)) { setError('An active registration already exists for this entry.'); return }
    const status = approvedCount(event, registrations) >= +event.capacity ? 'Waitlisted' : 'Pending'
    saveRegistration({ ...entry, id: crypto.randomUUID(), status })
    navigate('/registrations')
  }

  return <div className="account-page management-form">
    <Link to={event?.visibility === 'Public' ? '/tournaments/' + slug : '/tournaments'}>← Tournament</Link>
    <h1>Register for {event?.visibility === 'Public' ? event.name : 'a tournament'}</h1>
    <Card>
      {issue ? <Feedback error>{issue}</Feedback> : <>
        <p>{event.entryType} entry · {approvedCount(event, registrations)} of {event.capacity} places approved</p>
        {event.rules && <p className="management-divider">{event.rules}</p>}
        {teamEntry && ownTeams.length === 0 ?
          <EmptyState title="No eligible team">A team manager must register a team of the same sport. <Link to="/teams">Open my teams</Link></EmptyState> :
          <form className="account-form management-divider" onSubmit={submit}>
            {teamEntry ? <><label className="field">Team
              <select name="team" defaultValue="" required><option value="" disabled>Select a team</option>
                {ownTeams.map(team => <option key={team.id} value={team.id}>{team.name} ({team.roster.length} players)</option>)}</select>
            </label><p>Required roster size: {event.minRoster}–{event.maxRoster} players.</p></> :
              <Input id="entry-name" name="name" label="Participant name" defaultValue={user.name} required maxLength={80} />}
            {event.entryType === 'Pair' && <div className="management-fields">
              <Input id="partner-name" name="partner" label="Partner name" required maxLength={80} />
              <Input id="partner-email" name="partnerEmail" label="Partner email" type="email" required maxLength={254} />
            </div>}
            <label className="field">Note to organizer (optional)<textarea name="note" maxLength={500} rows={3} /></label>
            <label className="account-checkbox"><input type="checkbox" required /> I meet the tournament’s eligibility rules.</label>
            {error && <Feedback error>{error}</Feedback>}
            <div className="account-actions"><Button type="submit">Submit registration</Button><Link to={'/tournaments/' + slug}>Cancel</Link></div>
          </form>}
      </>}
    </Card>
  </div>
}

export function MyRegistrations({ user, events, registrations, saveRegistration }) {
  const email = emailKey(user.email)
  const mine = registrations.filter(item => item.owner === email || item.partnerEmail === email)
  return <div className="account-page">
    <div className="management-heading"><h1>My registrations</h1><Link className="button animate-pop secondary" to="/tournaments">Browse tournaments</Link></div>
    {mine.length ? <div className="management-grid registration-grid">{mine.map(item => {
      const event = events.find(event => event.slug === item.slug)
      const canWithdraw = item.owner === email && !registrationIssue(event) && ['Pending', 'Waitlisted', 'Approved'].includes(item.status)
      return <Card key={item.id}>
        <div className="management-row"><h2>{item.title}</h2><Badge>{item.status}</Badge></div>
        <p>{event?.name || 'Tournament unavailable'} · {item.type}</p>
        {item.reason && <p className="management-divider">Organizer decision: {item.reason}</p>}
        {canWithdraw && <div className="management-divider"><Button secondary onClick={() => saveRegistration({ ...item, status: 'Withdrawn' })}>Withdraw registration</Button></div>}
      </Card>
    })}</div> : <Card><EmptyState title="No registrations yet">Your demo submissions and decisions will appear here.</EmptyState></Card>}
  </div>
}

function ReviewCard({ event, item, registrations, saveRegistration }) {
  const [reason, setReason] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState('')
  const canReview = ['Pending', 'Waitlisted'].includes(item.status) && ['Registration open', 'Registration closed', 'Upcoming'].includes(event.status)

  function approve() {
    if (item.type === 'Team' && (item.roster.length < +event.minRoster || item.roster.length > +event.maxRoster)) {
      setError('This roster does not meet the tournament size requirements.')
      return
    }
    if (approvedCount(event, registrations) >= +event.capacity) {
      setError('All tournament places are already approved.')
      return
    }
    saveRegistration({ ...item, status: 'Approved' })
  }

  function reject(submit) {
    submit.preventDefault()
    if (!reason.trim()) { setError('Enter a reason for the rejection.'); return }
    saveRegistration({ ...item, status: 'Rejected', reason: reason.trim() })
    setRejecting(false)
    setError('')
  }

  return <Card>
    <div className="management-row"><h2>{item.title}</h2><Badge>{item.status}</Badge></div>
    <p>{item.type} · {item.roster.length} {item.roster.length === 1 ? 'participant' : 'participants'}</p>
    {item.note && <p className="management-divider">{item.note}</p>}
    <div className="management-divider"><Button secondary aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide roster' : 'Inspect roster'}</Button></div>
    {expanded && <Table columns={['Participant', 'Role / position']} rows={item.roster.map(member => [member.name, member.position])} />}
    {item.reason && <p className="management-divider">Rejection reason: {item.reason}</p>}
    {error && <Feedback error>{error}</Feedback>}
    {canReview && <div className="account-actions management-divider">
      <Button secondary onClick={() => { setRejecting(!rejecting); setError('') }}>Reject</Button>
      <Button onClick={approve}>Approve</Button>
    </div>}
    {canReview && rejecting && <form className="account-form management-divider" onSubmit={reject}>
      <Input id={'reason-' + item.id} label="Rejection reason" value={reason} required maxLength={300} onChange={event => setReason(event.target.value)} />
      <Button type="submit">Confirm rejection</Button>
    </form>}
  </Card>
}

export function RegistrationReview({ user, events, registrations, saveRegistration }) {
  const { slug } = useParams()
  const [filter, setFilter] = useState('Pending')
  const event = events.find(item => item.slug === slug && item.owner === emailKey(user.email))
  if (!event) return <div className="account-page"><h1>Registration review unavailable</h1><Link to="/organizer">Tournament management</Link></div>
  const entries = registrations.filter(item => item.slug === slug)
  const visible = entries.filter(item => filter === 'All' || filter === item.status)
  const participants = [...(event.participants || []), ...entries.filter(item => item.status === 'Approved').map(item => item.title)]
  return <div className="account-page">
    <Link to={'/organizer/tournaments/' + slug}>← {event.name}</Link>
    <div><h1>Registration requests</h1><p>{event.name} · {approvedCount(event, registrations)} of {event.capacity} places approved</p></div>
    <div className="sport-filters" role="group" aria-label="Registration status">
      {['All', 'Pending', 'Approved', 'Rejected', 'Waitlisted', 'Withdrawn'].map(status =>
        <Button key={status} secondary={filter !== status} aria-pressed={filter === status} onClick={() => setFilter(status)}>
          {status} ({status === 'All' ? entries.length : entries.filter(item => item.status === status).length})
        </Button>)}
    </div>
    {visible.length ? <div className="management-grid registration-grid">
      {visible.map(item => <ReviewCard key={item.id} item={item} event={event} registrations={registrations} saveRegistration={saveRegistration} />)}
    </div> : <Card><EmptyState title="No matching registrations">Choose another status to review more entries.</EmptyState></Card>}
    <Card><h2>Approved participants ({participants.length})</h2>
      {participants.length ? <ul className="detail-participants">{participants.map((name, index) => <li key={name + index}>{name}</li>)}</ul> : <p>No participants approved yet.</p>}
    </Card>
  </div>
}
