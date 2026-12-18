import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Input } from '../components'
import { sports } from '../discovery/tournaments'
import { emailKey, managesTeam, rosterHas } from './teamData'
import './management.css'

function TeamMark({ team }) {
  const color = sports.find(([sport]) => sport === team.sport)?.[1]
  return team.logo ? <img className="team-mark" src={team.logo} alt="" /> :
    <span className="team-mark" style={{ color }} aria-hidden="true">{team.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
}

function MembershipStatus({ team, item, onDecision }) {
  return <div className="management-row">
    <div><strong>{team || item.name}</strong><p>{item.type}{team ? '' : ' · ' + item.email}</p></div>
    <Badge>{item.status}</Badge>
    {onDecision && item.status === 'Pending' && <div className="account-actions">
      <Button onClick={() => onDecision('Accepted')}>{item.type === 'Request' ? 'Approve request' : 'Accept invitation'}</Button>
      <Button secondary onClick={() => onDecision('Declined')}>{item.type === 'Request' ? 'Reject request' : 'Decline invitation'}</Button>
    </div>}
  </div>
}

export function MyTeams({ user, teams, saveTeam }) {
  const email = emailKey(user.email)
  const own = teams.filter(team => managesTeam(user, team) || rosterHas(team, email))
  const other = teams.filter(team => !own.includes(team))
  const activity = teams.flatMap(team => team.membership.filter(item => item.email === email).map(item => ({ team, item })))
  return <div className="account-page">
    <div className="management-heading"><h1>My teams</h1>{user.role === 'manager' && <Link className="button animate-pop" to="/teams/new">Create team</Link>}</div>
    {own.length ? <div className="management-grid">{own.map(team => <Card key={team.id}>
      <div className="management-row"><TeamMark team={team} /><Badge>{team.sport}</Badge></div>
      <h2>{team.name}</h2><p>{team.manager} · {team.location}</p>
      <p className="management-divider">{team.roster.length} roster {team.roster.length === 1 ? 'member' : 'members'}</p>
      <div className="account-actions management-divider">
        <Link className="button animate-pop secondary" to={'/teams/' + team.id}>View roster</Link>
        {managesTeam(user, team) && <Link to={'/teams/' + team.id + '/edit'} aria-label={'Edit ' + team.name}>Edit</Link>}
      </div>
    </Card>)}</div> : <Card><EmptyState title="No teams yet">Accept an invitation or request to join a demo team.</EmptyState></Card>}
    <Card><h2>Invitations and requests</h2>
      {activity.length ? activity.map(({ team, item }) => <MembershipStatus key={team.id + item.type} team={team.name} item={item}
        onDecision={item.type === 'Invitation' ? status => saveTeam(decideMembership(team, item, status, user.name)) : undefined} />) :
        <p>There is no membership activity for this account.</p>}
    </Card>
    {other.length > 0 && <Card><h2>Find a demo team</h2><div className="management-list">
      {other.map(team => {
        const pending = team.membership.some(item => item.email === email && item.status === 'Pending')
        return <div className="management-row" key={team.id}>
          <div><strong>{team.name}</strong><p>{team.sport} · {team.location}</p></div>
          <Button secondary aria-label={pending ? 'Pending response from ' + team.name : 'Request to join ' + team.name} disabled={pending} onClick={() => saveTeam({ ...team,
            membership: [...team.membership.filter(item => item.email !== email || item.type !== 'Request'),
              { name: user.name, email, type: 'Request', status: 'Pending' }],
          })}>{pending ? 'Pending response' : 'Request to join'}</Button>
        </div>
      })}
    </div></Card>}
  </div>
}

function decideMembership(team, item, status, name = item.name) {
  return {
    ...team,
    membership: team.membership.map(entry => entry === item ? { ...entry, status } : entry),
    roster: status === 'Accepted' && !rosterHas(team, item.email) ?
      [...team.roster, { email: item.email, name, position: 'Player' }] : team.roster,
  }
}

export function TeamForm({ user, teams, saveTeam }) {
  const { id } = useParams()
  const team = teams.find(item => item.id === id)
  if (user.role !== 'manager' || (id && (!team || !managesTeam(user, team)))) return <TeamUnavailable />
  return <TeamEditor key={id || 'new'} team={team} user={user} teams={teams} saveTeam={saveTeam} />
}

function TeamEditor({ user, team, teams, saveTeam }) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [logo, setLogo] = useState(team?.logo)
  const [reading, setReading] = useState(false)

  function chooseLogo(event) {
    const file = event.target.files[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2_000_000) {
      setError('Choose a PNG, JPEG, or WebP file under 2 MB.')
      return
    }
    setReading(true)
    setError('')
    const reader = new FileReader()
    reader.onload = () => { setLogo(reader.result); setReading(false) }
    reader.onerror = () => { setError('Could not load that image.'); setReading(false) }
    reader.readAsDataURL(file)
  }

  function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const name = fields.get('name').trim()
    const location = fields.get('location').trim()
    if (!name || !location) { setError('Enter a team name and home city.'); return }
    const sport = fields.get('sport')
    if (teams.some(item => item.id !== team?.id && item.owner === emailKey(user.email) && item.sport === sport && item.name.toLowerCase() === name.toLowerCase())) {
      setError('You already manage a team with that name and sport.')
      return
    }
    const id = team?.id || crypto.randomUUID()
    saveTeam({
      roster: [], membership: [], owner: emailKey(user.email), manager: user.name,
      ...team, id, name, sport, location, description: fields.get('description').trim(), logo,
    })
    navigate('/teams/' + id, { state: { notice: team ? 'Team changes saved.' : 'Team created. You can now build its roster.' } })
  }

  return <div className="account-page management-form">
    <Link to="/teams">← My teams</Link><h1>{team ? 'Edit team' : 'Create team'}</h1>
    <Card><form className="account-form" onSubmit={submit}>
      <div className="management-fields">
        <Input id="team-name" name="name" label="Team name" required maxLength={80} defaultValue={team?.name} />
        <label className="field">Sport<select name="sport" defaultValue={team?.sport}>{sports.map(([sport]) => <option key={sport}>{sport}</option>)}</select></label>
        <Input id="team-city" name="location" label="Home city / region" required maxLength={80} defaultValue={team?.location} />
        <div>{logo && <img className="team-mark" src={logo} alt="Team crest preview" />}
          <Input id="team-logo" label="Team crest (optional)" type="file" accept="image/png,image/jpeg,image/webp" disabled={reading} onChange={chooseLogo} />
        </div>
      </div>
      <label className="field">Team description<textarea name="description" rows={4} maxLength={500} defaultValue={team?.description} /></label>
      {error && <Feedback error>{error}</Feedback>}
      <div className="account-actions"><Button type="submit" disabled={reading}>Save team</Button><Link to="/teams">Cancel</Link></div>
    </form></Card>
  </div>
}

function TeamUnavailable() {
  return <div className="account-page"><h1>Team unavailable</h1><p>This roster is available to its members and manager.</p><Link to="/teams">Return to my teams</Link></div>
}

function RosterEditor({ team, saveTeam }) {
  const [member, setMember] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const name = fields.get('name').trim()
    const email = emailKey(fields.get('email'))
    const position = fields.get('position').trim() || 'Player'
    if (!name) { setError('Enter the player’s name.'); return }
    if (fields.get('action') === 'invite') {
      if (rosterHas(team, email) || team.membership.some(item => item.email === email && item.status === 'Pending')) {
        setError('This address already has a roster place or a pending membership item.')
        return
      }
      saveTeam({ ...team, membership: [...team.membership.filter(item => item.email !== email || item.type !== 'Invitation'),
        { email, name, type: 'Invitation', status: 'Pending' }] })
      setNotice('Demo invitation created.')
    } else {
      if (team.roster.some(item => item.email !== member?.email && item.email === email)) { setError('This player is already on the roster.'); return }
      const next = { email, name, position }
      saveTeam({ ...team, roster: member ? team.roster.map(item => item.email === member.email ? next : item) : [...team.roster, next] })
      setNotice(member ? 'Roster member updated.' : 'Player added to the roster.')
    }
    setError('')
    setMember(null)
    form.reset()
  }

  return <>
    <Card><h2>Squad roster ({team.roster.length})</h2>
      {team.roster.length === 0 && <p>No players added yet.</p>}
      {team.roster.map(item => <div key={item.email} className="management-row management-divider">
        <div><strong>{item.name}</strong><p>{item.position}</p></div>
        <div className="account-actions">
          <Button secondary onClick={() => { setMember(item); setError(''); setNotice('') }} aria-label={'Edit ' + item.name}>Edit</Button>
          <Button secondary onClick={() => {
            saveTeam({ ...team, roster: team.roster.filter(entry => entry.email !== item.email) })
            if (member?.email === item.email) setMember(null)
            setNotice('Player removed from the roster.')
          }} aria-label={'Remove ' + item.name}>Remove</Button>
        </div>
      </div>)}
    </Card>
    <Card><h2>{member ? 'Edit roster member' : 'Add player or invite'}</h2>
      <form className="account-form" key={member?.email || 'add'} onSubmit={submit}>
        <div className="management-fields">
          <Input id="member-name" name="name" label="Player name" required maxLength={80} defaultValue={member?.name} />
          <Input id="member-email" name="email" label="Player email" type="email" required maxLength={254} defaultValue={member?.email} />
          <Input id="member-position" name="position" label="Position" maxLength={60} defaultValue={member?.position} />
          {!member && <label className="field">Action<select name="action"><option value="add">Add to roster</option><option value="invite">Send demo invitation</option></select></label>}
        </div>
        {error && <Feedback error>{error}</Feedback>}
        {notice && <Feedback>{notice}</Feedback>}
        <div className="account-actions"><Button type="submit">{member ? 'Save member' : 'Add player or invite'}</Button>
          {member && <Button type="button" secondary onClick={() => { setMember(null); setError('') }}>Cancel edit</Button>}</div>
      </form>
    </Card>
    <Card><h2>Membership activity</h2>{team.membership.length ? team.membership.map(item =>
      <MembershipStatus key={item.email + item.type} item={item} onDecision={item.type === 'Request' ?
        status => saveTeam(decideMembership(team, item, status)) : undefined} />) : <p>No membership activity yet.</p>}</Card>
  </>
}

export function TeamDetails({ user, teams, saveTeam }) {
  const { id } = useParams()
  const { state } = useLocation()
  const team = teams.find(item => item.id === id)
  if (!team || (!managesTeam(user, team) && !rosterHas(team, emailKey(user.email)))) return <TeamUnavailable />
  const manager = managesTeam(user, team)
  return <div className="account-page">
    <Link to="/teams">← My teams</Link>
    <Card className="management-heading"><TeamMark team={team} /><div><h1>{team.name}</h1><p>{team.sport} · {team.location} · Managed by {team.manager}</p><p>{team.description}</p></div>
      {manager && <Link className="button animate-pop" to={'/teams/' + id + '/edit'}>Edit team</Link>}
    </Card>
    {state?.notice && <Feedback>{state.notice}</Feedback>}
    {manager ? <RosterEditor key={team.id} team={team} saveTeam={saveTeam} /> : <Card>
      <h2>Squad roster ({team.roster.length})</h2>
      {team.roster.map(item => <div className="management-row management-divider" key={item.email}><strong>{item.name}</strong><p>{item.position}</p></div>)}
    </Card>}
  </div>
}
