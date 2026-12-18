import { useConfirm } from '../premium/confirmContext'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button, Card, Feedback, Input, Table } from '../components'
import { ScorePanel } from '../competition/MatchCentre'
import { entryGroups } from '../competition/scoring'
import { ChessFields } from '../competition/ChessFields'
import { ChessPairing } from './ChessPairing'
import { request } from '../api'
import { sports } from '../discovery/tournaments'
import { Resource } from './resource'
import { useResource } from './useResource'
import { useRealtime } from './realtime'
import { Competition } from './discovery'
import '../competition/competition.css'

import { scoreEvent, scorePayload, scoreView } from './scoreAdapter'

export function LiveCompetitionIndex({session, heading='Match centre', section='fixtures'}){
  const [params,setParams]=useSearchParams()
  const sport=params.get('sport')||''
  const events=useResource('/tournaments?limit=100'+(sport?'&sport='+encodeURIComponent(sport):''))
  return <div className="public-wrap public-section competition-page"><h1>{heading}</h1><nav className="account-actions" aria-label="Competition sections">{[["fixtures","Fixtures"],["standings","Standings"],["bracket","Bracket"],["statistics","Statistics"],["announcements","Announcements"]].map(([path,label])=><Link key={path} to={"/"+path+(params.toString()?"?"+params:"")}>{label}</Link>)}</nav><div className="sport-filters">{['',...sports.map(([sport])=>sport)].map(name=><Button key={name} secondary={sport!==name} onClick={()=>setParams(name?{sport:name}:{})}>{name||'All sports'}</Button>)}</div>
  <Resource result={events}>{data=>{
    const selected=data.items.find(event=>event.slug===params.get('tournament'))||data.items[0]
    return selected?<><Card><label className="field">Tournament<select value={selected.slug} onChange={e=>{const next=new URLSearchParams(params);next.set('tournament',e.target.value);setParams(next)}}>{data.items.map(event=><option key={event._id} value={event.slug}>{event.name}</option>)}</select></label><Link to={'/tournaments/'+selected.slug}>Open tournament</Link></Card><Competition key={selected._id} event={selected} token={session.token} section={section}/></>:<Card><p>No published tournaments.</p></Card>
  }}</Resource></div>
}
export function LiveMatch({session}){
  const {id}=useParams()
  const rt=useRealtime(session.token,'match',id)
  const match=useResource('/matches/'+id,session.token,rt.revision)
  const event=useResource(match.data?'/tournaments/'+match.data.tournament:null,session.token,rt.revision)
  return <div className="public-wrap public-section competition-page"><Link to="/matches">Back to match centre</Link><p role="status">{rt.connected?'Live connection active':'Automatic refresh every 30 seconds'}</p><Resource result={match}>{data=><Resource result={event}>{tournament=><Match match={data} event={tournament} session={session} reload={match.reload}/>}</Resource>}</Resource></div>
}
function Match({match,event,session,reload}){
  const confirm = useConfirm()
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const managed=session.user?.role==='organizer'&&session.user.id===event.owner
  const audit = useResource(managed ? '/matches/'+match._id+'/audit?limit=100' : null, session.token, match.updatedAt)
  const fixture={id:match._id,sides:match.sides.map(id=>match.entries.find(entry=>entry.id===id)?.label||'Awaiting participant'),status:match.status[0].toUpperCase()+match.status.slice(1),score:scoreView(event,match.score),winner:match.winner?match.sides.indexOf(match.winner):null,inningsOrder:match.score?.innings?.map(innings=>innings.side),mapFinished:match.score?.maps?.map(map=>map.finished)}
  async function run(path,method,body){
    setBusy(true);setError('');setNotice('')
    try{await request('/matches/'+match._id+path,{method,body,token:session.token});setNotice('Match updated.');reload()}
    catch(error){setError(error.message)}finally{setBusy(false)}
  }
  const groups = entryGroups(scoreEvent(event)).map(group => ({
    ...group,
    fields: group.fields.filter(field => !/^yellow|^red/.test(field.id)).map(field => {
      if (event.sport === 'Cricket' && field.id.startsWith('runs')) return { ...field, max: 1500 }
      if (event.sport === 'Football' && field.id === 'minute') return { ...field, max: event.config.duration + (match.stage === 'knockout' && event.config.extraTime ? 30 : 0) }
      return field
    }),
  }))
  if(event.sport==='Basketball')for(let index=2;index<=10;index++)groups.push({title:'Overtime '+index,fields:[0,1].map(side=>({id:'o'+index+side,label:'Points',side,min:0,max:300}))})
  const actions={scheduled:['start','cancel'],live:['pause','cancel'],paused:['resume','cancel']}[match.status]||[]
  return <><Card><h1>{fixture.sides.join(' vs ')}</h1><p>{event.name} · {match.status} · Round {match.round}</p><p>{match.scheduledAt?new Date(match.scheduledAt).toLocaleString():'Unscheduled'} · {match.venue||event.venue}</p></Card>
  <ScorePanel live fixture={fixture} event={{...scoreEvent(event),config:{...scoreEvent(event).config,recordedOvertime:match.score?.overtime?.length}}} writable={false}/>
  {managed&&<><Card><h2>Manage match</h2><div className="account-actions">{actions.filter(action=>action!=='cancel'||(match.stage!=='knockout'&&event.sport!=='Chess')).map(action=><Button key={action} disabled={busy} onClick={async ()=>{const reason=action==='cancel'?await confirm('Cancel this match?', 'Cancellation reason'):undefined;if(action==='cancel'&&!reason)return;run('/actions','POST',{action,...(reason&&{reason})})}}>{action}</Button>)}</div>
  {event.sport==='Chess'&&match.status==='scheduled'&&match.sides.length===2&&match.sides.every(Boolean)&&<Button secondary disabled={busy} onClick={()=>run('/chess-colours','PATCH',{})}>Swap White and Black</Button>}{event.sport==='Chess'&&match.status==='scheduled'&&!match.scheduledAt&&(event.format==='swiss'||(event.format==='single_elimination'&&match.round===1))&&<ChessPairing match={match} event={event} token={session.token} busy={busy} save={body=>run('/chess-pairing','PATCH',body)}/>}{match.status==='scheduled'&&<form className="account-form" onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget);run('/schedule','PATCH',{scheduledAt:new Date(fields.get('scheduledAt')).toISOString(),venue:fields.get('venue'),reason:fields.get('reason')})}}><Input id="schedule" name="scheduledAt" label="Match time (local)" type="datetime-local" required/><Input id="venue" name="venue" label="Venue" required defaultValue={match.venue||event.venue}/><Input id="reason" name="reason" label="Scheduling reason" required/><Button disabled={busy}>Save schedule</Button></form>}</Card>
  {match.status==='live'&&<Card><h2>Enter {event.sport} score</h2><form className="account-form" onSubmit={e=>{e.preventDefault();try{const fields=new FormData(e.currentTarget);run('/actions','POST',{action:e.nativeEvent.submitter.value,score:scorePayload(event,fields)})}catch(error){setError(error.message)}}}>{event.sport==='Chess'&&<ChessFields sides={fixture.sides} score={match.score} knockout={match.stage==='knockout'}/>}{event.sport==='Cricket'&&<label className="field">Batting first<select name="battingFirst" aria-label="Batting first" defaultValue={match.score?.innings?.[0]?.side||0}>{fixture.sides.map((side,index)=><option key={index} value={index}>{side}</option>)}</select></label>}{groups.map((group,index)=><fieldset key={group.title}><legend>{group.title}</legend><div className="management-fields">{group.fields.map(field=><Input key={field.id} id={'score-'+field.id} name={field.id} label={(field.side!==undefined?fixture.sides[field.side]+' ':'')+field.label} type={field.text||field.pattern?'text':'number'} min={field.min} max={field.max} pattern={field.pattern} defaultValue={fixture.score?.[field.id]}/>)}
  {event.sport==='Esports'&&<label><input type="checkbox" name={'finished'+(index+1)} defaultChecked={match.score?.maps?.[index]?.finished}/> Map finished</label>}</div></fieldset>)}<div className="account-actions"><Button disabled={busy} value="score">Save in progress</Button><Button disabled={busy} value="complete">Confirm result</Button></div></form></Card>}</>}
  {managed && <Card><h2>Match audit history</h2><Resource result={audit}>{data => data.items.length ? <Table columns={['Action','Previous status','Status','Reason','Recorded at']} rows={data.items.map(item => [item.action,item.previousStatus,item.status,item.reason||'—',new Date(item.createdAt).toLocaleString()])} /> : <p>No changes recorded yet.</p>}</Resource></Card>}
  {error&&<Feedback error>{error}</Feedback>}{notice&&<Feedback>{notice}</Feedback>}</>
}
