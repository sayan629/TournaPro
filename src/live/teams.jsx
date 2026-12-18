import { useConfirm } from '../premium/confirmContext'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Feedback, Input, Badge } from '../components'
import { sports } from '../discovery/tournaments'
import { request, resolveMediaUrl } from '../api'
import { Resource } from './resource'
import { useResource } from './useResource'
import { ImagePicker } from './profile'
import { uploadImage } from './media'
import '../management/management.css'

function useAction(token, reload) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function act(path, method, body) {
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await request(path, { method, body, token })
      setMessage('Changes saved.')
      reload?.()
      return { ok: true, result }
    } catch (error) { setError(error.message); return { ok: false } }
    finally { setBusy(false) }
  }
  return { busy, message, error, act }
}
function ActionStatus({ action }) {
  return <>{action.error && <Feedback error>{action.error}</Feedback>}{action.message && <Feedback>{action.message}</Feedback>}</>
}
function logo(team) { return team.logoKey || team.logoMedia ? '/api/v1/teams/' + team._id + '/logo' : undefined }
function TeamCard({ team, children }) {
  return <Card className="identity-card"><div className="identity-heading">{logo(team) ? <img className="team-mark" src={resolveMediaUrl(logo(team))} alt="" /> :
    <span className="identity-mark" aria-hidden="true">{team.name.slice(0, 2).toUpperCase()}</span>}
    <div><Badge>{team.sport}</Badge><h2><Link to={'/teams/' + team._id}>{team.name}</Link></h2></div></div><p>{team.location}</p><p>{team.description}</p>{children}</Card>
}
export function LiveTeams({ session }) {
  const { token, user } = session
  const mine = useResource('/teams/mine?limit=100', token)
  const all = useResource('/teams?limit=100')
  const inbox = useResource('/teams/inbox?limit=100', token)
  const action = useAction(token, () => { mine.reload(); inbox.reload() })
  return <div className="account-page"><div className="management-heading"><h1>My teams</h1>{['manager','admin'].includes(user.role) && <Link className="button animate-pop" to="/teams/new">Create team</Link>}</div>
    <ActionStatus action={action} />
    <Resource result={mine}>{data => data.items.length ? <div className="management-grid">{data.items.map(team => <TeamCard key={team._id} team={team} />)}</div> : <Card><p>No teams yet. Request membership or accept an invitation.</p></Card>}</Resource>
    <Card><h2>Invitations & requests</h2><Resource result={inbox}>{data => data.items.length ? data.items.map(item => <div className="management-row" key={item._id}><Link to={'/teams/' + item.team}>View team</Link><Badge>{item.kind} · {item.status}</Badge>{item.status === 'pending' && item.kind === 'invitation' && <div className="account-actions">{['accepted','rejected'].map(status => <Button key={status} disabled={action.busy} onClick={() => action.act('/teams/' + item.team + '/membership/' + item._id + '/decision', 'POST', { status })}>{status === 'accepted' ? 'Accept' : 'Reject'}</Button>)}</div>}</div>) : <p>No membership activity.</p>}</Resource></Card>
    <h2>Find teams</h2><Resource result={all}>{data => <div className="management-grid">{data.items.filter(team => !mine.data?.items.some(item => item._id === team._id)).map(team => <TeamCard key={team._id} team={team}><Button disabled={action.busy} onClick={() => action.act('/teams/' + team._id + '/requests', 'POST', {})}>Request to join</Button></TeamCard>)}</div>}</Resource>
  </div>
}
export function LiveTeamEditor({ session }) {
  const { id } = useParams()
  const result = useResource(id ? '/teams/' + id : null, session.token)
  if (id) return <Resource result={result}>{team => <TeamEditor key={team._id} session={session} team={team} />}</Resource>
  return <TeamEditor session={session} />
}
function TeamEditor({ session, team }) {
  const navigate = useNavigate()
  const [file,setFile] = useState(null), [error,setError] = useState(''), [busy,setBusy] = useState(false), [progress,setProgress] = useState(null)
  async function submit(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true); setError('')
    try {
      const saved = await request(team ? '/teams/' + team._id : '/teams', { method: team ? 'PATCH' : 'POST', token: session.token, body })
      if (file) {
        try { await uploadImage('/teams/' + saved._id + '/logo', file, session.token, setProgress) }
        catch (error) { navigate('/teams/' + saved._id, { state: { error: 'Team saved. Image upload failed: ' + error.message } }); return }
      }
      navigate('/teams/' + saved._id)
    } catch (error) { setError(error.message) }
    finally { setBusy(false); setProgress(null) }
  }
  return <div className="account-page management-form"><Link to="/teams">Back to teams</Link><h1>{team ? 'Edit team' : 'Create team'}</h1><Card><form className="account-form" onSubmit={submit}>
    <Input id="team-name" name="name" label="Team name" required maxLength={80} defaultValue={team?.name} />
    {!team && <label className="field">Sport<select name="sport">{sports.map(([sport]) => <option key={sport}>{sport}</option>)}</select></label>}
    <Input id="team-city" name="location" label="Home city" maxLength={100} defaultValue={team?.location} />
    <label className="field">Description<textarea name="description" maxLength={600} defaultValue={team?.description} /></label>
    <ImagePicker file={file} setFile={setFile} current={team && logo(team)} setError={setError} />
    {progress !== null && <progress max="100" value={progress} aria-label="Upload progress" />}
    {error && <Feedback error>{error}</Feedback>}<Button disabled={busy}>Save team</Button>
  </form></Card></div>
}
export function LiveTeamDetails({ session }) {
  const confirm = useConfirm()
  const { id } = useParams()
  const { state } = useLocation()
  const team = useResource('/teams/' + id, session.token)
  const roster = useResource('/teams/' + id + '/roster?limit=100', session.token)
  const queue = useResource('/teams/' + id + '/membership?limit=100', session.token)
  const action = useAction(session.token, () => { team.reload(); roster.reload(); queue.reload() })
  const navigate = useNavigate()
  return <div className="account-page"><Link to="/teams">Back to teams</Link>{state?.error && <Feedback error>{state.error}</Feedback>}<Resource result={team}>{data => {
    const manager = data.owner === session.user.id || session.user.role === 'admin' || roster.data?.items.some(row => row.user === session.user.id && row.role === 'manager')
    return <><TeamCard team={data}>{manager && <div className="account-actions"><Link className="button animate-pop" to={'/teams/' + id + '/edit'}>Edit team</Link>{(data.owner === session.user.id || session.user.role === 'admin') && <Button secondary disabled={action.busy} onClick={async () => { if (await confirm('Deactivate this team?') && (await action.act('/teams/' + id, 'DELETE')).ok) navigate('/teams') }}>Deactivate team</Button>}</div>}</TeamCard>
    <ActionStatus action={action} /><Card><h2>Roster</h2><Resource result={roster}>{rows => rows.items.map(row => <div className="management-row" key={row._id}><div><strong>{row.name || row.user}</strong><p>{row.position || row.role}</p></div>{manager && row.user !== data.owner && <div className="account-actions"><Button secondary disabled={action.busy} onClick={() => action.act('/teams/' + id + '/members/' + row.user, 'PATCH', {role: row.role === 'manager' ? 'member' : 'manager'})}>{row.role === 'manager' ? 'Demote' : 'Promote'}</Button><Button secondary disabled={action.busy} onClick={async () => await confirm('Remove this member?') && action.act('/teams/' + id + '/members/' + row.user, 'DELETE')}>Remove</Button></div>}</div>)}</Resource></Card>
    {manager && <Card><h2>Add or invite a player</h2><form className="account-form" onSubmit={e => { e.preventDefault(); const fields = new FormData(e.currentTarget); const invite = fields.get('action') === 'invite'; action.act('/teams/' + id + (invite ? '/invitations' : '/members'), 'POST', {userId: fields.get('userId'), ...(!invite && { position: fields.get('position') })}) }}>
    <Input id="user-id" name="userId" label="Player account ID" required pattern="[a-fA-F0-9]{24}" /><Input id="position" name="position" label="Position" maxLength={80} /><label className="field">Action<select name="action"><option value="invite">Send invitation</option><option value="add">Add to roster</option></select></label><Button disabled={action.busy}>Submit</Button></form></Card>}
    <Card><h2>Membership activity</h2><Resource result={queue}>{rows => rows.items.map(item => <div className="management-row" key={item._id}><div><strong>{item.user}</strong><p>{item.kind} · {item.status}</p></div>{item.status === 'pending' && ((manager && item.kind === 'request') || (item.user === session.user.id && item.kind === 'invitation')) && <div className="account-actions">{['accepted','rejected'].map(status => <Button key={status} disabled={action.busy} onClick={() => action.act('/teams/' + id + '/membership/' + item._id + '/decision', 'POST', {status})}>{status === 'accepted' ? 'Accept' : 'Reject'}</Button>)}</div>}</div>)}</Resource></Card></>
  }}</Resource></div>
}
