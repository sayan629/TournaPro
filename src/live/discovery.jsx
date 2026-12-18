import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Input, Table } from '../components'
import { Landing } from '../discovery/Landing'
import { TournamentCard } from '../discovery/TournamentCard'
import { sports, displayDate } from '../discovery/tournaments'
import { Resource } from './resource'
import { useResource } from './useResource'
import { useRealtime } from './realtime'
import { Avatar } from '../account/Avatar'
import { resolveMediaUrl } from '../api'
import { TournamentBracket } from '../premium/TournamentBracket'

const statusLabels = { registration_open: 'Registration open', registration_closed: 'Registration closed', upcoming: 'Upcoming', ongoing: 'Ongoing', completed: 'Completed', cancelled: 'Cancelled', draft: 'Draft', suspended: 'Suspended' }
const formats = { single_elimination: 'Single elimination', round_robin: 'Round robin', groups_then_knockout: 'Group stage and knockout', swiss: 'Swiss' }
function eventView(event) {
  return { ...event, status: statusLabels[event.status], format: formats[event.format], image: event.bannerKey || event.bannerMedia ? resolveMediaUrl('/api/v1/tournaments/' + event._id + '/banner') : undefined }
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
      <label className="field">Status<select aria-label="Status" value={params.get('status') || ''} onChange={e => change('status', e.target.value)}><option value="">All statuses</option>{Object.entries(statusLabels).filter(([key]) => !['draft','suspended'].includes(key)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <Input id="location" label="Location" value={params.get('location') || ''} onChange={e => change('location', e.target.value)} />
      <Input id="date" label="On or after" type="date" value={params.get('date') || ''} onChange={e => change('date', e.target.value)} />
      <label className="field">Sort by<select aria-label="Sort by" value={params.get('sort') || 'start'} onChange={e => change('sort', e.target.value)}><option value="start">Start date</option><option value="updated">Recently updated</option></select></label>
    </Card>
    <div className="sport-filters">{['', ...sports.map(([sport]) => sport)].map(sport => <Button key={sport} secondary={(params.get('sport') || '') !== sport} onClick={() => change('sport', sport)}>{sport || 'All sports'}</Button>)}</div>
    <Resource result={result}>{data => <><p role="status">{data.total} tournaments</p>{data.items.length ? <div className="tournament-grid">{data.items.map(event => <TournamentCard key={event._id} event={eventView(event)} />)}</div> : <EmptyState title="No tournaments match">Change your filters to search again.</EmptyState>}
    <div className="catalog-pages"><Button secondary disabled={data.page === 1} onClick={() => change('page', data.page - 1)}>Previous</Button><span>Page {data.page}</span><Button secondary disabled={data.page * data.limit >= data.total} onClick={() => change('page', data.page + 1)}>Next</Button></div></>}</Resource>
  </div>
}
function entryLabel(entries, id) { return entries?.find(entry => entry.id === id)?.label || 'Awaiting participant' }
export function MatchTable({ data, sport }) {
  return data.items.length ? <Table columns={['Round', 'Match', 'Schedule', 'Status']} rows={data.items.map(item => [item.group || item.round, <Link key={item._id} to={'/matches/' + item._id}>{item.sides.map((id, side) => sport === 'Chess' ? (side === 0 ? 'White: ' : 'Black: ') + entryLabel(data.entries, id) : entryLabel(data.entries, id)).join(' · ')}</Link>, item.scheduledAt ? new Date(item.scheduledAt).toLocaleString() : 'Unscheduled', item.status])} /> : <EmptyState title="No fixtures published">Fixtures will appear when generated.</EmptyState>
}
function OrganizerName({ id }) {
  const result = useResource('/users/' + id + '/profile')
  return <p>Organizer {result.data ? <Link to={'/players/' + id}>{result.data.fullName}</Link> : result.error ? 'Unavailable' : 'Loading...'}</p>
}

export function LiveTournament({ token, user }) {
  const { slug } = useParams()
  const result = useResource('/tournaments/' + encodeURIComponent(slug), token)
  const [share, setShare] = useState('')
  return <div className="public-wrap public-section"><Resource result={result}>{event => <><div className="page-heading"><div><h1>{event.name}</h1><p>{event.sport} · {formats[event.format]} · {statusLabels[event.status]}</p></div><Link className="button animate-pop secondary" to="/tournaments">All tournaments</Link></div>
    <Card>{eventView(event).image && event.visibility === 'public' && <img className="detail-banner" src={eventView(event).image} alt="" />}<p>{event.description}</p><OrganizerName id={event.owner} /><p>{event.entryType} · {event.capacity} entry places · {event.timezone}</p><p>{event.venue} · {event.location}</p><p>{displayDate(event.start)} – {displayDate(event.end)}</p><p>Registration closes {displayDate(event.closes)}</p><p>{event.rules}</p>
      <div className="account-actions">{user && <Link to={"/reports?targetType=tournament&targetId="+event._id}>Report tournament</Link>}<Button secondary onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); setShare('Tournament link copied.') } catch { setShare('Copy the link from your address bar.') } }}>Share tournament</Button>
      {event.status === 'registration_open' && new Date(event.opens) <= new Date() && new Date(event.closes) > new Date() && (user || event.visibility === 'public') && <Link className="button animate-pop" to={user ? '/tournaments/' + slug + '/register' : '/login'} state={{ registrationSlug: slug }}>Register {event.entryType}</Link>}</div>{share && <Feedback>{share}</Feedback>}</Card>
    <Competition event={event} token={token} /></>}</Resource></div>
}

function Pagination({ data, change }) {
  return <div className="catalog-pages">
    <Button secondary disabled={data.page <= 1} onClick={() => change(data.page - 1)}>Previous</Button>
    <span>Page {data.page}</span>
    <Button secondary disabled={data.page * data.limit >= data.total} onClick={() => change(data.page + 1)}>Next</Button>
  </div>
}

function FixtureList({ base, token, refresh, event }) {
  const [filters, setFilters] = useState({})
  const [page, setPage] = useState(1)
  const query = new URLSearchParams({ limit: '20', page: String(page) })
  for (const key of ['stage', 'group', 'round', 'status']) if (filters[key]) query.set(key, filters[key])
  if (filters.date) query.set('date', filters.date + 'T00:00:00.000Z')
  const result = useResource(base + '/fixtures?' + query, token, refresh)
  function change(key, value) {
    setFilters(current => ({ ...current, [key]: value }))
    setPage(1)
  }
  return <Card><h2>Fixtures & results</h2>
    <div className="management-fields">
      <label className="field">Stage<select aria-label="Stage" value={filters.stage || ''} onChange={e => change('stage', e.target.value)}><option value="">All stages</option>{['league','group','knockout'].map(stage => <option key={stage}>{stage}</option>)}</select></label>
      <label className="field">Status<select aria-label="Status" value={filters.status || ''} onChange={e => change('status', e.target.value)}><option value="">All statuses</option>{['scheduled','live','paused','completed','cancelled','bye'].map(status => <option key={status}>{status}</option>)}</select></label>
      <Input id="fixture-group" label="Group" maxLength={8} value={filters.group || ''} onChange={e => change('group', e.target.value)} />
      <Input id="fixture-round" label="Round" type="number" min={1} max={256} value={filters.round || ''} onChange={e => change('round', e.target.value)} />
      <Input id="fixture-date" label="Date (UTC)" type="date" value={filters.date || ''} onChange={e => change('date', e.target.value)} />
    </div>
    <Resource result={result}>{data => <><MatchTable data={data} sport={event.sport} /><Pagination data={data} change={setPage} /></>}</Resource>
  </Card>
}

function Participants({base, token, refresh}) {
  const [page, setPage] = useState(1)
  const result = useResource(base + '/participant-labels?limit=40&page=' + page, token, refresh)
  return <Card><h2>Participants</h2><Resource result={result}>{data => <>
    {data.items.length ? <ul className="detail-participants">{data.items.map(item => <li key={item.id}>
      {item.teamId ? <Link to={'/team/' + item.teamId}>{item.label}</Link> : item.players?.length ? item.players.map((player,index) =>
        <span key={player.id}>{index > 0 && ' / '}<Link to={'/players/' + player.id}>{player.label}</Link></span>) : item.label}
    </li>)}</ul> : <p>No approved participants.</p>}
    <Pagination data={data} change={setPage} />
  </>}</Resource></Card>
}

function StandingsPanel({base, token, refresh, event}) {
  const [group, setGroup] = useState('')
  const result = useResource(base + '/standings?limit=100', token, refresh)
  return <Card><h2>{event.entryType === 'team' ? 'Team standings' : 'Participant standings'}</h2>
    <Resource result={result}>{data => data.items.length ? <>
      <p>{data.tieBreak}</p>
      {data.items.some(row => row.group) && <label className="field">Group
        <select value={group} onChange={e => setGroup(e.target.value)}><option value="">All groups</option>
          {[...new Set(data.items.map(row => row.group).filter(Boolean))].map(name => <option key={name}>{name}</option>)}
        </select></label>}
      {event.sport === 'Chess' && data.champion && <p>Champion: {entryLabel(data.entries, data.champion)}</p>}
      {event.sport === 'Chess' ? <Table columns={['Rank','Player','Played','Won','Lost','Drawn','Points','Buchholz','Sonneborn-Berger','Win %']}
        rows={data.items.map(row => [row.rank, entryLabel(data.entries,row.participant),row.played,row.won,row.lost,row.drawn,row.points,
          row.metrics.buchholz,row.metrics.sonnebornBerger,row.metrics.winPercentage.toFixed(1)+'%'])} /> :
      <Table columns={['Group','Rank','Participant','Played','Won','Lost','Drawn','Points','For','Against','Difference','Qualification']}
        rows={data.items.filter(row => !group || row.group === group).map(row => [row.group || 'League', row.rank, entryLabel(data.entries,row.participant),
          row.played,row.won,row.lost,row.drawn,row.points,row.metrics.for+' '+row.metrics.unit,
          row.metrics.against+' '+row.metrics.unit,row.metrics.difference ?? 'Unavailable',row.qualification])} />}
    </> : <EmptyState title="No standings yet">Confirmed results will populate this table.</EmptyState>}</Resource>
  </Card>
}

function BracketPanel({base, token, refresh}) {
  const result = useResource(base + '/bracket?limit=100', token, refresh)
  return <Card><h2>Knockout bracket</h2><Resource result={result}>{data =>
    data.items.length ? <TournamentBracket data={data} /> : <p>No knockout fixtures.</p>
  }</Resource></Card>
}

function StatisticsPanel({base, token, refresh, event}) {
  const [page, setPage] = useState(1)
  const result = useResource(base + '/statistics?limit=20&page=' + page, token, refresh)
  return <Card><h2>Tournament statistics</h2><Resource result={result}>{data => <>
    <div className="management-grid management-metrics">
      <Card><p>Total fixtures</p><strong>{data.totalFixtures}</strong></Card>
      <Card><p>Completed matches</p><strong>{data.completed}</strong></Card>
    </div>
    <h3>{event.entryType === 'team' ? 'Team performance' : event.entryType === 'pair' ? 'Pair performance' : 'Player performance'}</h3>
    {data.items.length ? <Table columns={['Participant','Played','Won','Lost','Drawn','For','Against','Additional metrics']}
      rows={data.items.map(row => [entryLabel(data.entries, row.participant), row.played, row.won, row.lost, row.drawn,
        row.metrics.for + ' ' + row.metrics.unit, row.metrics.against + ' ' + row.metrics.unit,
        event.sport === 'Chess' ? (row.metrics.winPercentage ?? 0).toFixed(1) + '% wins' :
        row.metrics.wicketsTaken !== undefined ? row.metrics.wicketsTaken + ' wickets taken, ' + row.metrics.wicketsLost + ' lost' :
          row.metrics.pointsFor !== undefined ? row.metrics.pointsFor + ' points/rounds for, ' + row.metrics.pointsAgainst + ' against' : '—'])} /> :
      <p>No completed match statistics yet.</p>}
    {event.entryType !== 'individual' && <p>Scores are recorded for the {event.entryType}; individual contributions are unavailable.</p>}
    <Pagination data={data} change={setPage} />
  </>}</Resource></Card>
}

function AnnouncementsPanel({base, token, refresh}) {
  const [page, setPage] = useState(1)
  const result = useResource(base + '/announcements?limit=20&page=' + page, token, refresh)
  return <Card><h2>Announcements</h2><Resource result={result}>{data => <>
    {data.items.length ? data.items.map(item => <section className="management-divider animate-in" key={item._id}>
      <h3>{item.title}</h3><p>{item.body}</p><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
    </section>) : <p>No announcements published.</p>}
    <Pagination data={data} change={setPage} />
  </>}</Resource></Card>
}

export function Competition({ event, token, section='all' }) {
  const { revision: refresh, connected } = useRealtime(token, 'tournament', event._id)
  const base = '/tournaments/' + event._id
  const props = {base, token, refresh, event}
  return <div className="account-page">
    <p role="status">{connected ? 'Live updates connected' : 'Automatic refresh every 30 seconds'}</p>
    {section === 'all' && <Participants {...props} />}
    {['all','fixtures'].includes(section) && <FixtureList {...props} />}
    {['all','standings','statistics'].includes(section) && <StandingsPanel {...props} />}
    {['all','bracket'].includes(section) && <BracketPanel {...props} />}
    {['all','statistics'].includes(section) && <StatisticsPanel {...props} />}
    {['all','announcements'].includes(section) && <AnnouncementsPanel {...props} />}
  </div>
}

export function PublicTeam({ user }) {
  const { id } = useParams()
  const result = useResource('/teams/' + id)
  return <div className="public-wrap public-section"><Resource result={result}>{team => <Card className="identity-card">
    <div className="identity-heading">{(team.logoKey || team.logoMedia) ? <img className="team-mark" src={resolveMediaUrl('/api/v1/teams/'+team._id+'/logo')} alt="" /> :
      <span className="identity-mark" aria-hidden="true">{team.name.slice(0, 2).toUpperCase()}</span>}
      <div><Badge>{team.sport}</Badge><h1>{team.name}</h1></div></div><p>{team.location}</p><p>{team.description}</p>
    <div className="account-actions">{user && <Link className="button animate-pop" to={'/teams/'+id}>View membership</Link>}{user && <Link to={"/reports?targetType=team&targetId="+id}>Report team</Link>}<Link to="/tournaments">Browse tournaments</Link></div>
  </Card>}</Resource></div>
}

export function PublicPlayer({ user }) {
  const { id } = useParams()
  const result = useResource('/users/'+id+'/profile')
  return <div className="public-wrap public-section"><Resource result={result}>{player => <Card className="identity-card">
    <div className="identity-heading"><Avatar src={player.avatarUrl} name={player.fullName} />
      <div><Badge>TournaPro member</Badge><h1>{player.fullName}</h1></div></div>
    <div className="account-actions">{user?.id===id && <Link className="button animate-pop" to="/profile">My profile</Link>}<Link to="/tournaments">Browse tournaments</Link></div>
  </Card>}</Resource></div>
}
