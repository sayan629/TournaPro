import { useConfirm } from '../premium/confirmContext'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Feedback, Input, Table } from '../components'
import { request } from '../api'
import { TournamentManagement, TournamentWizard } from '../management/TournamentManagement'
import { configDefaults } from '../management/tournamentData'
import { Competition } from './discovery'
import { Resource } from './resource'
import { useResource } from './useResource'
import { ImagePicker } from './profile'
import { uploadImage } from './media'
import { TournamentCode } from './accessCodes'
import { OrganizerInsights } from '../premium/Insights'

const formats = { single_elimination: 'Single elimination', round_robin: 'Round robin', groups_then_knockout: 'Group stage and knockout', swiss: 'Swiss' }
const statuses = { draft:'Draft', upcoming:'Upcoming', registration_open:'Registration open', registration_closed:'Registration closed', ongoing:'Ongoing', completed:'Completed', cancelled:'Cancelled', suspended:'Suspended', archived:'Archived' }
const inverse = (map, value) => Object.keys(map).find(key => map[key] === value)
const title = value => value[0].toUpperCase() + value.slice(1)
function toView(event, user) {
  const config = { ...configDefaults(event.sport), ...event.config }
  if (event.sport === 'Football') for (const key of ['extraTime','penalties']) config[key] = config[key] ? 'Enabled' : 'Disabled'
  if (event.sport === 'Basketball') config.periods = String(config.periods)
  const bestKey = { Badminton:'games', Volleyball:'sets', Esports:'series' }[event.sport]
  if (bestKey) config[bestKey] = 'Best of ' + event.config.bestOf
  return { ...event, owner: user.email, status: statuses[event.status], format: formats[event.format], visibility: title(event.visibility), entryType: title(event.entryType), config,
    ...Object.fromEntries(['opens','closes','start','end'].map(key => [key,event[key].slice(0,10)])) }
}
function payload(draft) {
  const config = { ...draft.config }
  if (draft.sport === 'Football') { config.duration = Number(config.duration); for (const key of ['extraTime','penalties']) config[key] = config[key] === 'Enabled' }
  const bestKey = { Badminton:'games', Volleyball:'sets', Esports:'series' }[draft.sport]
  if (bestKey) { config.bestOf = Number(config[bestKey].at(-1)); delete config[bestKey] }
  for (const key of ['overs','playingXI','points','periods','periodLength','overtime','setPoints','decidingPoints','minutes','rounds']) if (key in config) config[key] = Number(config[key])
  return { ...Object.fromEntries(['name','slug','sport','description','location','venue','timezone','rules'].map(key => [key,draft[key]])), config,
    format: inverse(formats,draft.format), entryType: draft.entryType.toLowerCase(), visibility: draft.visibility.toLowerCase(),
    capacity: Number(draft.capacity), ...(draft.entryType === 'Team' && { minRoster:Number(draft.minRoster), maxRoster:Number(draft.maxRoster) }),
    ...Object.fromEntries(['opens','closes','start','end'].map(key => [key,new Date(draft[key]+'T00:00:00Z').toISOString()])) }
}
export function LiveOrganizer({ session }) {
  const result = useResource('/tournaments?mine=true&limit=100',session.token)
  return <Resource result={result}>{data => <div className="account-page"><OrganizerInsights events={data.items} /><TournamentManagement user={session.user} events={data.items.map(event => toView(event,session.user))} /></div>}</Resource>
}
export function LiveWizard({ session }) {
  const { slug } = useParams()
  const result = useResource(slug ? '/tournaments/' + slug : null,session.token)
  const navigate = useNavigate()
  async function save(draft, action) {
    const event = result.data
    const saved = await request(event ? '/tournaments/' + event._id : '/tournaments', {method:event ? 'PUT':'POST',token:session.token,body:payload(draft)})
    if (action === 'publish') {
      try { await request('/tournaments/' + saved._id + '/publish',{method:'POST',token:session.token,body:{}}) }
      catch (error) { navigate('/organizer/tournaments/' + saved.slug, { state: { error: 'Draft saved. Publication failed: ' + error.message } }); return { navigated: true } }
    }
  }
  if (slug) return <Resource result={result}>{event => event.owner === session.user.id && event.status === 'draft' ? <TournamentWizard live user={session.user} events={[toView(event,session.user)]} saveEvent={save} /> : <Feedback error>Only your drafts can be edited.</Feedback>}</Resource>
  return <TournamentWizard live user={session.user} events={[]} saveEvent={save} />
}
const transitions = {
  draft:['publish','cancelled'],upcoming:['registration_open','registration_closed','ongoing','suspended','cancelled'],
  registration_open:['registration_closed','ongoing','suspended','cancelled'],registration_closed:['ongoing','suspended','cancelled'],
  ongoing:['completed','suspended','cancelled'],suspended:['upcoming','registration_open','registration_closed','ongoing','cancelled'],
}
export function LiveManaged({ session }) {
  const { slug } = useParams()
  const result = useResource('/tournaments/' + slug,session.token)
  const { state } = useLocation()
  return <>{state?.error && <Feedback error>{state.error}</Feedback>}<Resource result={result}>{event => event.owner === session.user.id ? <Managed event={event} token={session.token} reload={result.reload} /> : <Feedback error>You do not manage this tournament.</Feedback>}</Resource></>
}
function Managed({ event, token, reload }) {
  const confirm = useConfirm()
  const [error,setError]=useState(''), [notice,setNotice]=useState(''), [busy,setBusy]=useState(false), [file,setFile]=useState(null), [progress,setProgress]=useState(null)
  const base='/tournaments/'+event._id
  async function run(path,method,body) {
    setBusy(true);setError('');setNotice('')
    try { await request(path,{method,body,token}); setNotice('Changes saved.');reload() }
    catch(error){setError(error.message)} finally{setBusy(false)}
  }
  return <div className="account-page"><Link to="/organizer">Back to tournaments</Link><Card><h1>{event.name}</h1><p>{statuses[event.status]} · {event.sport} · {formats[event.format]}</p><p>{event.description}</p>
    <div className="account-actions">{event.status === 'draft' && <Link className="button animate-pop" to={'/organizer/tournaments/'+event.slug+'/edit'}>Edit draft</Link>}<Link className="button animate-pop secondary" to={'/organizer/tournaments/'+event.slug+'/registrations'}>Review registrations</Link><Link to={'/tournaments/'+event.slug}>View tournament</Link></div>
    <h2>Lifecycle</h2><div className="account-actions">{(transitions[event.status]||[]).map(status => <Button key={status} disabled={busy} onClick={async () => await confirm('Change tournament to '+(statuses[status]||status)+'?') && run(base+(status==='publish'?'/publish':'/status'),status==='publish'?'POST':'PATCH',status==='publish'?{}:{status})}>{status==='publish'?'Publish':statuses[status]}</Button>)}</div>
    {['registration_closed','ongoing'].includes(event.status) && !event.fixturesGeneratedAt && <Button disabled={busy} onClick={() => run(base+'/fixtures/generate','POST',{})}>Generate fixtures</Button>}
  </Card>{event.status !== "draft" && <TournamentCode event={event} token={token} />}<Card><h2>Tournament banner</h2><ImagePicker file={file} setFile={setFile} setError={setError}/>{progress!==null && <progress max="100" value={progress} aria-label="Upload progress"/>}<Button disabled={busy||!file} onClick={async()=>{setBusy(true);setError('');try{await uploadImage(base+'/banner',file,token,setProgress);setNotice('Banner uploaded.');setFile(null);reload()}catch(error){setError(error.message)}finally{setBusy(false);setProgress(null)}}}>Upload banner</Button></Card>
  <Card><h2>Publish announcement</h2><form className="account-form" onSubmit={e=>{e.preventDefault();run(base+'/announcements','POST',Object.fromEntries(new FormData(e.currentTarget)))}}><Input id="announcement-title" name="title" label="Title" required maxLength={120}/><label className="field">Announcement<textarea name="body" required maxLength={4000}/></label><Button disabled={busy}>Publish</Button></form></Card>
  {error&&<Feedback error>{error}</Feedback>}{notice&&<Feedback>{notice}</Feedback>}<Competition event={event} token={token}/></div>
}
export function LiveRegister({ session }) {
  const { slug } = useParams()
  const result = useResource('/tournaments/'+slug,session.token)
  const teams = useResource('/teams/mine?limit=100',session.token)
  const navigate=useNavigate()
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  return <div className="account-page"><Resource result={result}>{event=><Card><h1>Register for {event.name}</h1><p>{title(event.entryType)} entry · {event.sport}</p><form className="account-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await request('/tournaments/'+event._id+'/registrations',{method:'POST',token:session.token,body:Object.fromEntries(new FormData(e.currentTarget))});navigate('/registrations')}catch(error){setError(error.message)}finally{setBusy(false)}}}>
    {event.entryType==='team'&&<Resource result={teams}>{data=><label className="field">Team<select name="teamId" required><option value="">Choose a team</option>{data.items.filter(team=>team.sport===event.sport&&team.membershipRole==='manager').map(team=><option key={team._id} value={team._id}>{team.name}</option>)}</select></label>}</Resource>}
    {event.entryType==='pair'&&<Input id="partner-id" name="partnerId" label="Partner account ID" required pattern="[a-fA-F0-9]{24}"/>}
    <label className="field">Note<textarea name="note" maxLength={600}/></label>{error&&<Feedback error>{error}</Feedback>}<Button disabled={busy}>Submit registration</Button></form></Card>}</Resource></div>
}
export function LiveRegistrations({ session, review = false }) {
  const confirm = useConfirm()
  const { slug } = useParams()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const event = useResource(review ? '/tournaments/' + slug : null, session.token)
  const path = review ? event.data && '/tournaments/' + event.data._id + '/registrations' : '/registrations/me'
  const query = new URLSearchParams({ limit: '20', page: String(page) })
  if (review && status) query.set('status', status)
  const result = useResource(path ? path + '?' + query : null, session.token)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function act(item, decision) {
    const reason = decision === 'rejected' ? await confirm('Reject this registration?', 'Reason for rejection') : undefined
    if (decision === 'rejected' && !reason) return
    if (decision === 'withdraw' && !await confirm('Withdraw this registration?')) return
    setBusy(true)
    setError('')
    try {
      await request('/registrations/' + item._id + (decision === 'withdraw' ? '/withdraw' : '/decision'), {
        method: decision === 'withdraw' ? 'POST' : 'PATCH', token: session.token,
        body: decision === 'withdraw' ? {} : { status: decision, ...(reason && { reason }) },
      })
      result.reload()
    } catch (error) { setError(error.message) }
    finally { setBusy(false) }
  }

  return <div className="account-page">
    <h1>{review ? 'Registration review' : 'My registrations'}</h1>
    {review && <label className="field">Status<select aria-label="Registration status" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
      <option value="">All entries</option>{['pending','approved','rejected','withdrawn'].map(value => <option key={value} value={value}>{title(value)}</option>)}
    </select></label>}
    {error && <Feedback error>{error}</Feedback>}
    {review && event.error && <Feedback error>{event.error}</Feedback>}
    <Resource result={result}>{data => <>
      <Card>{data.items.length ? <Table columns={['Tournament','Entry','Roster','Status','Note','Actions']} rows={data.items.map(item => [
        <Link key={item._id} to={'/tournaments/' + item.tournament}>{item.tournamentName || event.data?.name || 'View tournament'}</Link>,
        <div key={item._id}><strong>{item.entryLabel || item.entryType}</strong><p>{item.entryType}</p></div>,
        <details key={'roster'+item._id}><summary>{item.participantNames?.length || 0} participants</summary>{item.participantNames?.map((name,index) => <p key={index}>{name}</p>)}</details>,
        item.status, item.reason || item.note,
        <div key={'action'+item._id} className="account-actions">
          {review && item.status === 'pending' ? ['approved','rejected'].map(decision => <Button key={decision} disabled={busy} onClick={() => act(item,decision)}>{title(decision)}</Button>) :
            !review && ['pending','approved'].includes(item.status) ? <Button disabled={busy} secondary onClick={() => act(item,'withdraw')}>Withdraw</Button> : null}
        </div>,
      ])} /> : <p>No registrations match.</p>}</Card>
      <div className="catalog-pages"><Button secondary disabled={page === 1} onClick={() => setPage(page-1)}>Previous</Button>
        <span>Page {page}</span><Button secondary disabled={page * data.limit >= data.total} onClick={() => setPage(page+1)}>Next</Button></div>
    </>}</Resource>
  </div>
}
