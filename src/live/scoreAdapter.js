import { chessPayload } from '../competition/chessResult'

export function scoreView(event, score) {
  if(!score)return undefined
  const result={}
  const fill=(prefix,rows)=>rows?.forEach((row,index)=>row.forEach((value,side)=>{result[prefix+(index+1)+side]=String(value)}))
  switch(event.sport){
    case 'Chess': return score
    case 'Cricket': for(const innings of score.innings){const side=innings.side;for(const key of ['runs','wickets','overs'])result[key+side]=String(innings[key])}break
    case 'Football': score.goals.forEach((value,side)=>{result['goals'+side]=String(value)});score.penalties?.forEach((value,side)=>{result['pk'+side]=String(value)});if(score.minute!==undefined)result.minute=String(score.minute);break
    case 'Badminton':fill('g',score.games);break
    case 'Basketball':fill('p',score.quarters);fill('o',score.overtime);break
    case 'Volleyball':fill('s',score.sets);break
    case 'Esports':fill('m',score.maps.map(map=>map.rounds));score.maps.forEach((map,index)=>{result['map'+(index+1)]=map.name});break
  }
  return result
}
export function scoreEvent(event){
  const config={...event.config}
  if(event.sport==='Volleyball')config.sets='Best of '+config.bestOf
  if(event.sport==='Esports')config.series='Best of '+config.bestOf
  if(event.sport==='Football')config.penalties=config.penalties?'Enabled':'Disabled'
  return {...event,config}
}
export function scorePayload(event,fields){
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
    case 'Chess':return chessPayload(fields)
    case 'Cricket': {
      const first = value('battingFirst') === '1' ? 1 : 0
      return {innings:[first,1-first].filter(side=>['runs','wickets','overs'].some(key=>value(key+side)!=='')).map(side=>({side,runs:numeric('runs'+side),wickets:numeric('wickets'+side),overs:value('overs'+side)}))}
    }
    case 'Football':return {goals:[numeric('goals0'),numeric('goals1')],...(value('minute')!==''&&{minute:numeric('minute')}),...((value('pk0')!==''||value('pk1')!=='')&&{penalties:[numeric('pk0'),numeric('pk1')]})}
    case 'Badminton':return {games:rows('g',event.config.bestOf)}
    case 'Basketball':return {quarters:rows('p',event.config.periods),overtime:rows('o',10)}
    case 'Volleyball':return {sets:rows('s',event.config.bestOf)}
    case 'Esports':return {maps:rows('m',event.config.bestOf).map((rounds,index)=>({name:value('map'+(index+1)),rounds,finished:fields.has('finished'+(index+1))}))}
  }
}
