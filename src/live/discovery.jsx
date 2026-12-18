import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button, Card, EmptyState, Input, Table } from '../components'
import { Landing } from '../discovery/Landing'
import { TournamentCard } from '../discovery/TournamentCard'
import { sports, displayDate } from '../discovery/tournaments'
import { Resource } from './resource'
import { useResource } from './useResource'
import { useRealtime } from './realtime'

const statusLabels = { registration_open: 'Registration open', registration_closed: 'Registration closed', upcoming: 'Upcoming', ongoing: 'Ongoing', completed: 'Completed', cancelled: 'Cancelled', draft: 'Draft', suspended: 'Suspended' }
const formats = { single_elimination: 'Single elimination', round_robin: 'Round robin', groups_then_knockout: 'Group stage and knockout' }
function eventView(event) {
  return { ...event, status: statusLabels[event.status], format: formats[event.format], image: event.bannerKey || event.bannerMedia ? '/api/v1/tournaments/' + event._id + '/banner' : undefined }
}
export function LiveLanding({ user }) {
  const result = useResource('/tournaments?limit=3')
  return <><Landing user={user} visibleEvents={(result.data?.items || []).map(eventView)} live />
    <div className="public-wrap"><Resource result={result}>{data => !data.items.length && <EmptyState title="No published tournaments yet">Check back when organizers publish competitions.</EmptyState>}</Resource></div></>
}
export function LiveDiscovery() {
  const [params, setParams] = useSearchParams()
  const query = new URLSearchParams()
  for (const key of ['q', 'sport', 'status', 'location', 'sort', 'page']) if (params.get(key)) query.set(key, params.get(key))
  if (params.get('date')) query.set('date', params.get('date') + 'T00:00:00.000Z')
  query.set('limit', '6')
  const result = useResource('/tournaments?' + query)
  function change(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: key === 'q' })
  }
  return <div className="public-wrap public-section discovery-page"><h1>Explore tournaments</h1><p>Browse published tournaments by sport, date and location.</p>
    <Card className="discovery-filters">
      <Input id="query" label="Search tournaments" value={params.get('q') || ''} onChange={e => change('q', e.target.value)} />
      <label className="field">Status<select value={params.get('status') || ''} onChange={e => change('status', e.target.value)}><option value="">All statuses</option>{Object.entries(statusLabels).filter(([key]) => !['draft','suspended'].includes(key)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <Input id="location" label="Location" value={params.get('location') || ''} onChange={e => change('location', e.target.value)} />
      <Input id="date" label="On or after" type="date" value={params.get('date') || ''} onChange={e => change('date', e.target.value)} />
      <label className="field">Sort by<select value={params.get('sort') || 'start'} onChange={e => change('sort', e.target.value)}><option value="start">Start date</option><option value="updated">Recently updated</option></select></label>
    </Card>
    <div className="sport-filters">{['', ...sports.map(([sport]) => sport)].map(sport => <Button key={sport} secondary={(params.get('sport') || '') !== sport} onClick={() => change('sport', sport)}>{sport || 'All sports'}</Button>)}</div>
    <Resource result={result}>{data => <><p role="status">{data.total} tournaments</p>{data.items.length ? <div className="tournament-grid">{data.items.map(event => <TournamentCard key={event._id} event={eventView(event)} />)}</div> : <EmptyState title="No tournaments match">Change your filters to search again.</EmptyState>}
    <div className="catalog-pages"><Button secondary disabled={data.page === 1} onClick={() => change('page', data.page - 1)}>Previous</Button><span>Page {data.page}</span><Button secondary disabled={data.page * data.limit >= data.total} onClick={() => change('page', data.page + 1)}>Next</Button></div></>}</Resource>
  </div>
}
function entryLabel(entries, id) { return entries?.find(entry => entry.id === id)?.label || 'Awaiting participant' }
export function MatchTable({ data }) {
  return data.items.length ? <Table columns={['Round', 'Match', 'Schedule', 'Status']} rows={data.items.map(item => [item.group || item.round, <Link key={item._id} to={'/matches/' + item._id}>{item.sides.map(id => entryLabel(data.entries, id)).join(' vs ')}</Link>, item.scheduledAt ? new Date(item.scheduledAt).toLocaleString() : 'Unscheduled', item.status])} /> : <EmptyState title="No fixtures published">Fixtures will appear when generated.</EmptyState>
}
export function LiveTournament({ token, user }) {
  const { slug } = useParams()
  const result = useResource('/tournaments/' + encodeURIComponent(slug), token)
  return <div className="public-wrap public-section"><Resource result={result}>{event => <><div className="page-heading"><div><h1>{event.name}</h1><p>{event.sport} · {formats[event.format]} · {statusLabels[event.status]}</p></div><Link className="button secondary" to="/tournaments">All tournaments</Link></div>
    <Card>{eventView(event).image && event.visibility === 'public' && <img className="detail-banner" src={eventView(event).image} alt="" />}<p>{event.description}</p><p>{event.venue} · {event.location}</p><p>{displayDate(event.start)} – {displayDate(event.end)}</p><p>Registration closes {displayDate(event.closes)}</p><p>{event.rules}</p>
      {event.status === 'registration_open' && new Date(event.opens) <= new Date() && new Date(event.closes) >= new Date() && <Link className="button" to={user ? '/tournaments/' + slug + '/register' : '/login'} state={{ registrationSlug: slug }}>Register {event.entryType}</Link>}</Card>
    <Competition event={event} token={token} /></>}</Resource></div>
}
export function Competition({ event, token }) {
  const { revision: refresh } = useRealtime(token, 'tournament', event._id)
  const base = '/tournaments/' + event._id
  const fixtures = useResource(base + '/fixtures?limit=100', token, refresh)
  const standings = useResource(base + '/standings?limit=100', token, refresh)
  const bracket = useResource(base + '/bracket?limit=100', token, refresh)
  const announcements = useResource(base + '/announcements?limit=100', token, refresh)
  const participants = useResource(base + '/participant-labels?limit=100', token, refresh)
  return <div className="account-page">
    <Card><h2>Participants</h2><Resource result={participants}>{data => data.items.length ? <ul className="detail-participants">{data.items.map(item => <li key={item.id}>{item.label}</li>)}</ul> : <p>No approved participants.</p>}</Resource></Card>
    <Card><h2>Fixtures & results</h2><Resource result={fixtures}>{data => <MatchTable data={data} />}</Resource></Card>
    <Card><h2>Standings</h2><Resource result={standings}>{data => data.items.length ? <><p>{data.tieBreak}</p><Table columns={['Group','Rank','Participant','Played','Won','Lost','Drawn','Points','For','Against','Difference','Qualification']} rows={data.items.map(row => [row.group || 'League', row.rank, entryLabel(data.entries, row.participant), row.played, row.won, row.lost, row.drawn, row.points, row.metrics.for + ' ' + row.metrics.unit, row.metrics.against + ' ' + row.metrics.unit, row.metrics.difference ?? 'Unavailable', row.qualification])} /></> : <EmptyState title="No standings yet">Confirmed results will populate this table.</EmptyState>}</Resource></Card>
    <Card><h2>Knockout bracket</h2><Resource result={bracket}>{data => <><div className="bracket-scroll"><div className="live-bracket">{[...new Set(data.items.map(item=>item.round))].map(round=><div className="bracket-round" key={round}><h3>Round {round}</h3>{data.items.filter(item=>item.round===round).map(item=><Card key={item._id}><Link to={"/matches/"+item._id}>{item.sides.map(id=>entryLabel(data.entries,id)).join(" vs ")}</Link><p>{item.status}</p>{item.winner && <p>Winner: {entryLabel(data.entries,item.winner)}</p>}</Card>)}</div>)}</div></div>{!data.items.length&&<p>No knockout fixtures.</p>}{data.champion && <p>Champion: {entryLabel(data.entries, data.champion)}</p>}</>}</Resource></Card>
    <Card><h2>Tournament statistics</h2><Resource result={fixtures}>{data=><p>{data.total} fixtures · {data.items.filter(item=>item.status==="completed").length} completed among displayed fixtures. Player-level statistics are unavailable from recorded match scores.</p>}</Resource></Card>
    <Card><h2>Announcements</h2><Resource result={announcements}>{data => data.items.length ? data.items.map(item => <section key={item._id}><h3>{item.title}</h3><p>{item.body}</p></section>) : <p>No announcements published.</p>}</Resource></Card>
  </div>
}
