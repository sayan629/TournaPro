import { useSearchParams } from 'react-router-dom'
import { Button, Card, EmptyState, Input } from '../components'
import { TournamentCard } from './TournamentCard'
import { sports } from './tournaments'

const pageSize = 6
const futureStatuses = new Set(['Registration open', 'Upcoming'])

function FilterSelect({ label, value, onChange, options }) {
  return (
    <label className="field">{label}
      <select value={value} onChange={event => onChange(event.target.value)}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  )
}

export function Discovery({ tournaments }) {
  const statuses = [...new Set(tournaments.map(event => event.status))].sort()
  const locations = [...new Set(tournaments.map(event => event.location))].sort()
  const [params, setParams] = useSearchParams()
  const read = key => params.get(key) || ''
  const query = read('q')
  const sport = read('sport')
  const status = read('status')
  const location = read('location')
  const date = read('date')
  const sort = read('sort')
  const matches = tournaments.filter(event =>
    event.name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!sport || event.sport === sport) && (!status || event.status === status) &&
    (!location || event.location === location) && (!date || (event.end || event.start) >= date)
  ).sort((a, b) => {
    if (sort === 'updated') return b.updated.localeCompare(a.updated)
    const upcomingFirst = Number(futureStatuses.has(b.status)) - Number(futureStatuses.has(a.status))
    return (sort === 'upcoming' && upcomingFirst) || a.start.localeCompare(b.start)
  })
  const pages = Math.max(1, Math.ceil(matches.length / pageSize))
  const requested = Number.parseInt(read('page'), 10)
  const page = Math.max(1, Math.min(pages, requested || 1))

  function change(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: key === 'q' })
  }

  return (
    <div className="public-wrap public-section discovery-page">
      <h1>Explore tournaments</h1>
      <p>Browse demo events by sport, registration status, date, or location.</p>
      <Card className="discovery-filters">
        <Input id="tournament-search" label="Search tournaments" type="search" value={query}
          onChange={event => change('q', event.target.value)} placeholder="Tournament name" />
        <FilterSelect label="Status" value={status} onChange={value => change('status', value)}
          options={ [['', 'All statuses'], ...statuses.map(value => [value, value])] } />
        <FilterSelect label="Location" value={location} onChange={value => change('location', value)}
          options={ [['', 'All locations'], ...locations.map(value => [value, value])] } />
        <Input id="tournament-date" label="On or after" type="date" value={date} onChange={event => change('date', event.target.value)} />
        <FilterSelect label="Sort by" value={sort} onChange={value => change('sort', value)}
          options={ [['', 'Start date'], ['upcoming', 'Upcoming first'], ['updated', 'Recently updated']] } />
      </Card>
      <div className="sport-filters" role="group" aria-label="Filter by sport">
        {['', ...sports.map(([name]) => name)].map(value =>
          <Button key={value} secondary={sport !== value} aria-pressed={sport === value} onClick={() => change('sport', value)}>{value || 'All sports'}</Button>
        )}
      </div>
      <div className="public-section-heading">
        <p role="status">{matches.length} {matches.length === 1 ? 'tournament' : 'tournaments'}</p>
        {(query || sport || status || location || date || sort) && <Button secondary onClick={() => setParams({})}>Clear filters</Button>}
      </div>
      {matches.length ? <div className="tournament-grid">{matches.slice((page - 1) * pageSize, page * pageSize).map(event => <TournamentCard key={event.slug} event={event} />)}</div>
        : <Card><EmptyState title="No tournaments match">Try another search or clear the filters.</EmptyState></Card>}
      {pages > 1 && <nav className="catalog-pages" aria-label="Tournament pages">
        <Button secondary disabled={page === 1} onClick={() => change('page', String(page - 1))}>Previous</Button>
        <span>Page {page} of {pages}</span>
        <Button secondary disabled={page === pages} onClick={() => change('page', String(page + 1))}>Next</Button>
      </nav>}
    </div>
  )
}
