import { useState } from 'react'
import { JoinTournament, TournamentCode } from './accessCodes'
import { Link, NavLink, Outlet, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, Feedback, Input, Table } from '../components'
import { request } from '../api'
import { Resource } from './resource'
import { useResource } from './useResource'
import { useRealtime } from './realtime'
import { DataBars, MetricValue, PlayerInsights } from '../premium/Insights'

const sections=['overview','users','teams','tournaments','reports','audit']
const metricLabels={users:'Total users',activeUsers:'Active users',teams:'Active teams',tournaments:'Tournaments',registrations:'Registrations',matches:'Matches',openReports:'Open reports'}
export function LiveAdminLayout(){return <div className="account-page admin-workspace"><nav className="admin-nav" aria-label="Administration sections">{sections.map(section=><NavLink key={section} to={section==='overview'?'/admin':'/admin/'+section} end>{section[0].toUpperCase()+section.slice(1)}</NavLink>)}</nav><Outlet/></div>}
export function LiveAdmin({session,section='overview'}){
  const [search,setSearch]=useState(''),[page,setPage]=useState(1),[selection,setSelection]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
  const searchable=['users','teams','tournaments'].includes(section)
  const result=useResource('/admin/'+section+(section==='overview'?'':'?limit=20&page='+page+(searchable&&search?'&q='+encodeURIComponent(search):'')),session.token)
  async function submit(event){
    event.preventDefault();setBusy(true);setError('');setNotice('')
    const fields=Object.fromEntries(new FormData(event.currentTarget))
    const body=section==='reports'?{status:fields.action,note:fields.reason}:section==='users'?{[fields.kind]:fields.action,reason:fields.reason}:{action:fields.action,reason:fields.reason}
    try{await request('/admin/'+section+'/'+selection._id+(['teams','tournaments'].includes(section)?'/moderation':''),{method:'PATCH',token:session.token,body});setSelection(null);setNotice('Moderation saved.');result.reload()}
    catch(error){setError(error.message)}finally{setBusy(false)}
  }
  if(section==='overview')return <div className="account-page"><h1>Platform administration</h1><Resource result={result}>{data=><><div className="admin-metrics">{Object.entries(data).map(([key,value])=><Card key={key}><p>{metricLabels[key] || key}</p><strong><MetricValue value={value} /></strong></Card>)}</div><DataBars title="Platform overview" description="Current platform counts." items={Object.entries(data).filter(([,value])=>typeof value==="number").map(([key,value])=>({label:metricLabels[key]||key,value}))} /></>}</Resource><Card><h2>Audit history</h2><Link to="/admin/audit">Review platform activity</Link></Card></div>
  return <div className="account-page"><h1>{section==='audit'?'Audit log':section[0].toUpperCase()+section.slice(1)+' management'}</h1>
    {searchable&&<Card><Input id="admin-search" label="Search" type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></Card>}
    {error&&<Feedback error>{error}</Feedback>}{notice&&<Feedback>{notice}</Feedback>}
    {selection&&<AdminDecision key={selection._id} section={section} selection={selection} submit={submit} busy={busy} close={()=>setSelection(null)}/>}
    {selection && section === 'tournaments' && selection.status !== 'draft' && <TournamentCode key={selection._id} event={selection} token={session.token} />}
    <Resource result={result}>{data=><><Card>{data.items.length?<Table columns={section==='audit'?['Action','Actor','Target','Date','Details']:['Name / target','Status','Details','Actions']} rows={data.items.map(item=>section==='audit'?[item.action,item.actor,item.target,new Date(item.createdAt).toLocaleString(),JSON.stringify(item.metadata||{})]:[item.fullName||item.name||item.target,item.status||(item.active?'Active':'Inactive'),item.email||item.sport||item.description,item._id===session.user.id?'Current account':<Button key={item._id} secondary onClick={()=>{setSelection(item);setError('');setNotice('')}}>Manage</Button>])}/>:<p>No records match.</p>}</Card><div className="catalog-pages"><Button secondary disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button><span>Page {page}</span><Button secondary disabled={page*data.limit>=data.total} onClick={()=>setPage(page+1)}>Next</Button></div></>}</Resource>
  </div>
}
function AdminDecision({section,selection,submit,busy,close}){
  const [kind,setKind]=useState('status')
  const options=section==='users'?(kind==='role'?['player','team_manager','organizer','admin']:['active','inactive','suspended']):section==='teams'?['suspend','restore']:section==='tournaments'?['approve','reject','suspend','cancel']:['under_review','resolved','dismissed']
  return <Card><h2>Moderate {selection.fullName||selection.name||selection.target}</h2><form className="account-form" onSubmit={submit}>
    {section==='users'&&<label className="field">Change<select name="kind" value={kind} onChange={e=>setKind(e.target.value)}><option value="status">Account status</option><option value="role">Role</option></select></label>}
    <label className="field">Action<select key={kind} name="action">{options.map(value=><option key={value}>{value}</option>)}</select></label>
    <Input id="admin-reason" name="reason" label="Reason for audit" required maxLength={400}/><div className="account-actions"><Button disabled={busy}>Confirm action</Button><Button type="button" secondary onClick={close}>Cancel</Button></div></form></Card>
}

export function LiveNotifications({session}){
  const rt=useRealtime(session.token)
  const [unread,setUnread]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[page,setPage]=useState(1)
  const result=useResource('/notifications?limit=20&page='+page+(unread?'&unread=true':''),session.token,rt.revision)
  async function mark(item){setBusy(true);setError('');try{await request('/notifications/'+item._id+'/read',{method:'PATCH',token:session.token,body:{read:!item.readAt}});result.reload()}catch(error){setError(error.message)}finally{setBusy(false)}}
  return <div className="account-page"><h1>Notifications</h1><p role="status">{rt.connected?'Live connection active':'Automatic refresh every 30 seconds'}</p><Button secondary onClick={()=>{setUnread(!unread);setPage(1)}}>{unread?'Show all':'Show unread'}</Button>{error&&<Feedback error>{error}</Feedback>}
  <Resource result={result}>{data=><><Card>{data.items.length?data.items.map(item=><div className="management-row management-divider" key={item._id}><div><h3>{item.type.replaceAll('.',' ').replaceAll('_',' ')}</h3><p>{item.status} · {new Date(item.createdAt).toLocaleString()}</p><Link to={item.match?'/matches/'+item.match:'/tournaments/'+item.tournament}>View event</Link></div><Badge>{item.readAt?'Read':'Unread'}</Badge><Button secondary disabled={busy} onClick={()=>mark(item)}>{item.readAt?'Mark unread':'Mark read'}</Button></div>):<p>No notifications.</p>}</Card><div className="catalog-pages"><Button secondary disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button><span>Page {page}</span><Button secondary disabled={page*data.limit>=data.total} onClick={()=>setPage(page+1)}>Next</Button></div></>}</Resource></div>
}
export function LiveDashboard({session}){
  const records=useResource('/registrations/me?limit=20',session.token)
  const teams=useResource('/teams/mine?limit=20',session.token)
  return <div className="account-page player-dashboard"><h1>Welcome, {session.user.name}</h1><Card className="dashboard-welcome"><div><h2>Your tournament workspace</h2><p>Manage teams, follow registrations, and explore competitions.</p></div><Link className="button animate-pop" to="/tournaments">Browse tournaments</Link></Card><JoinTournament session={session} /><div className="management-grid"><Card className="dashboard-summary-card"><h2>My teams</h2><Resource result={teams}>{data=><strong><MetricValue value={data.total} /></strong>}</Resource><Link to="/teams">View teams</Link></Card><Card className="dashboard-summary-card"><h2>My registrations</h2><Resource result={records}>{data=><strong><MetricValue value={data.total} /></strong>}</Resource><Link to="/registrations">View registrations</Link></Card><Card className="dashboard-summary-card"><h2>Notifications</h2><Link to="/notifications">Open inbox</Link></Card></div><PlayerInsights records={records.data} token={session.token} /></div>
}

export function LiveReports({session}){
  const [params] = useSearchParams()
  const result=useResource('/reports/me?limit=100',session.token)
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  async function submit(event){
    event.preventDefault();const form=event.currentTarget;setError('');setNotice('');setBusy(true)
    try{await request('/reports',{method:'POST',token:session.token,body:Object.fromEntries(new FormData(form))});form.reset();result.reload();setNotice('Report submitted for review.')}catch(error){setError(error.message)}finally{setBusy(false)}
  }
  return <div className="account-page"><h1>My reports</h1><Card><h2>Submit a report</h2><form className="account-form" onSubmit={submit}><label className="field">Target type<select name="targetType" defaultValue={params.get("targetType")||"user"}>{['user','team','tournament'].map(type=><option key={type}>{type}</option>)}</select></label><Input id="report-target" name="targetId" defaultValue={params.get("targetId")||""} label="Target account, team or tournament ID" required pattern="[a-fA-F0-9]{24}"/><label className="field">Category<select name="category">{['harassment','spam','inappropriate_content','fraud','rules_violation','other'].map(category=><option key={category}>{category}</option>)}</select></label><label className="field">Description<textarea name="description" required maxLength={2000}/></label><Button disabled={busy}>Submit report</Button></form>{error&&<Feedback error>{error}</Feedback>}{notice&&<Feedback>{notice}</Feedback>}</Card><Card><h2>Report history</h2><Resource result={result}>{data=>data.items.length?<Table columns={['Target','Category','Status','Description']} rows={data.items.map(item=>[item.target,item.category,item.status,item.description])}/>:<p>No reports yet.</p>}</Resource></Card></div>
}
