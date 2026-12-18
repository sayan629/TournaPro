import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button, Card, Feedback, Input } from '../components'
import { ScorePanel } from '../competition/MatchCentre'
import { entryGroups } from '../competition/scoring'
import { request } from '../api'
import { sports } from '../discovery/tournaments'
import { Resource } from './resource'
import { useResource } from './useResource'
import { useRealtime } from './realtime'
import { Competition } from './discovery'
import '../competition/competition.css'

function scoreView(event, score) {
  if(!score)return undefined
  const result={}
  const fill=(prefix,rows)=>rows?.forEach((row,index)=>row.forEach((value,side)=>{result[prefix+(index+1)+side]=String(value)}))
  switch(event.sport){
    case 'Cricket': for(const innings of score.innings){const side=innings.side;for(const key of ['runs','wickets','overs'])result[key+side]=String(innings[key])}break
    case 'Football': score.goals.forEach((value,side)=>{result['goals'+side]=String(value)});score.penalties?.forEach((value,side)=>{result['pk'+side]=String(value)});if(score.minute!==undefined)result.minute=String(score.minute);break
    case 'Badminton':fill('g',score.games);break
    case 'Basketball':fill('p',score.quarters);fill('o',score.overtime);break
    case 'Volleyball':fill('s',score.sets);break
    case 'Esports':fill('m',score.maps.map(map=>map.rounds));score.maps.forEach((map,index)=>{result['map'+(index+1)]=map.name});break
  }
  return result
}
function scoreEvent(event){
  const config={...event.config}
  if(event.sport==='Volleyball')config.sets='Best of '+config.bestOf
  if(event.sport==='Esports')config.series='Best of '+config.bestOf
  if(event.sport==='Football')config.penalties=config.penalties?'Enabled':'Disabled'
  return {...event,config}
}
function scorePayload(event,fields){
  const value=key=>String(fields.get(key)??'').trim()
  const numeric=key=>{if(value(key)==='')throw new Error('Enter both scores for each recorded round.');return Number(value(key))}
  function rows(prefix,count){
    const result=[]
    for(let i=1;i<=count;i++){
      if(value(prefix+i+'0')===''&&value(prefix+i+'1')==='')continue
      if(result.length!==i-1)throw new Error('Enter rounds in order.')
      result.push([numeric(prefix+i+'0'),numeric(prefix+i+'1')])
    }
    return result
  }
  switch(event.sport){
    case 'Cricket':return {innings:[0,1].filter(side=>['runs','wickets','overs'].some(key=>value(key+side)!=='')).map(side=>({side,runs:numeric('runs'+side),wickets:numeric('wickets'+side),overs:value('overs'+side)}))}
    case 'Football':return {goals:[numeric('goals0'),numeric('goals1')],...(value('minute')!==''&&{minute:numeric('minute')}),...((value('pk0')!==''||value('pk1')!=='')&&{penalties:[numeric('pk0'),numeric('pk1')]})}
    case 'Badminton':return {games:rows('g',event.config.bestOf)}
    case 'Basketball':return {quarters:rows('p',event.config.periods),overtime:rows('o',10)}
    case 'Volleyball':return {sets:rows('s',event.config.bestOf)}
    case 'Esports':return {maps:rows('m',event.config.bestOf).map((rounds,index)=>({name:value('map'+(index+1)),rounds,finished:fields.has('finished'+(index+1))}))}
  }
}
export function LiveCompetitionIndex({session, heading='Match centre'}){
  const [params,setParams]=useSearchParams()
  const sport=params.get('sport')||''
  const events=useResource('/tournaments?limit=100'+(sport?'&sport='+encodeURIComponent(sport):''))
  return <div className="public-wrap public-section competition-page"><h1>{heading}</h1><div className="sport-filters">{['',...sports.map(([sport])=>sport)].map(name=><Button key={name} secondary={sport!==name} onClick={()=>setParams(name?{sport:name}:{})}>{name||'All sports'}</Button>)}</div>
  <Resource result={events}>{data=>{
    const selected=data.items.find(event=>event.slug===params.get('tournament'))||data.items[0]
    return selected?<><Card><label className="field">Tournament<select value={selected.slug} onChange={e=>{const next=new URLSearchParams(params);next.set('tournament',e.target.value);setParams(next)}}>{data.items.map(event=><option key={event._id} value={event.slug}>{event.name}</option>)}</select></label><Link to={'/tournaments/'+selected.slug}>Open tournament</Link></Card><Competition key={selected._id} event={selected} token={session.token}/></>:<Card><p>No published tournaments.</p></Card>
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
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const managed=session.user?.role==='organizer'&&session.user.id===event.owner
  const fixture={id:match._id,sides:match.sides.map(id=>match.entries.find(entry=>entry.id===id)?.label||'Awaiting participant'),status:match.status[0].toUpperCase()+match.status.slice(1),score:scoreView(event,match.score),winner:match.winner?match.sides.indexOf(match.winner):null}
  async function run(path,method,body){
    setBusy(true);setError('');setNotice('')
    try{await request('/matches/'+match._id+path,{method,body,token:session.token});setNotice('Match updated.');reload()}
    catch(error){setError(error.message)}finally{setBusy(false)}
  }
  const groups=entryGroups(scoreEvent(event)).map(group=>({...group,fields:group.fields.filter(field=>!/^yellow|^red/.test(field.id))}))
  if(event.sport==='Basketball')for(let index=2;index<=10;index++)groups.push({title:'Overtime '+index,fields:[0,1].map(side=>({id:'o'+index+side,label:'Points',side,min:0,max:300}))})
  const actions={scheduled:['start','cancel'],live:['pause','cancel'],paused:['resume','cancel']}[match.status]||[]
  return <><Card><h1>{fixture.sides.join(' vs ')}</h1><p>{event.name} · {match.status} · Round {match.round}</p><p>{match.scheduledAt?new Date(match.scheduledAt).toLocaleString():'Unscheduled'} · {match.venue||event.venue}</p></Card>
  <ScorePanel fixture={fixture} event={{...scoreEvent(event),config:{...scoreEvent(event).config,recordedOvertime:match.score?.overtime?.length}}} writable={false}/>
  {managed&&<><Card><h2>Manage match</h2><div className="account-actions">{actions.filter(action=>action!=='cancel'||match.stage!=='knockout').map(action=><Button key={action} disabled={busy} onClick={()=>{const reason=action==='cancel'?window.prompt('Cancellation reason'):undefined;if(action==='cancel'&&!reason)return;run('/actions','POST',{action,...(reason&&{reason})})}}>{action}</Button>)}</div>
  {match.status==='scheduled'&&<form className="account-form" onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget);run('/schedule','PATCH',{scheduledAt:new Date(fields.get('scheduledAt')).toISOString(),venue:fields.get('venue'),reason:fields.get('reason')})}}><Input id="schedule" name="scheduledAt" label="Match time (local)" type="datetime-local" required/><Input id="venue" name="venue" label="Venue" required defaultValue={match.venue||event.venue}/><Input id="reason" name="reason" label="Scheduling reason" required/><Button disabled={busy}>Save schedule</Button></form>}</Card>
  {match.status==='live'&&<Card><h2>Enter {event.sport} score</h2><form className="account-form" onSubmit={e=>{e.preventDefault();try{const fields=new FormData(e.currentTarget);run('/actions','POST',{action:e.nativeEvent.submitter.value,score:scorePayload(event,fields)})}catch(error){setError(error.message)}}}>{groups.map((group,index)=><fieldset key={group.title}><legend>{group.title}</legend><div className="management-fields">{group.fields.map(field=><Input key={field.id} id={'score-'+field.id} name={field.id} label={(field.side!==undefined?fixture.sides[field.side]+' ':'')+field.label} type={field.text||field.pattern?'text':'number'} min={field.min} max={field.max} pattern={field.pattern} defaultValue={fixture.score?.[field.id]}/>)}
  {event.sport==='Esports'&&<label><input type="checkbox" name={'finished'+(index+1)} defaultChecked={match.score?.maps?.[index]?.finished}/> Map finished</label>}</div></fieldset>)}<div className="account-actions"><Button disabled={busy} value="score">Save in progress</Button><Button disabled={busy} value="complete">Confirm result</Button></div></form></Card>}</>}
  {error&&<Feedback error>{error}</Feedback>}{notice&&<Feedback>{notice}</Feedback>}</>
}
