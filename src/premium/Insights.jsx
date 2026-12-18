import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '../components'
import { useResource } from '../live/useResource'

export function MetricValue({ value }) {
  const [display, setDisplay] = useState(value)
  useEffect(() => {
    if (typeof value !== 'number' || !Number.isFinite(value) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let frame, start
    function tick(time) {
      if (start === undefined) start = time
      const progress = Math.min((time - start) / 350, 1)
      setDisplay(Math.round(value * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span aria-label={String(value)}><span aria-hidden="true">{display}</span></span>
}

export function DataBars({ title, items, description }) {
  const [selected, setSelected] = useState('')
  const max = Math.max(1, ...items.map(item => item.value))
  const active = items.find(item => item.label === selected)
  return <Card className="insight-chart"><h2>{title}</h2>{description && <p>{description}</p>}
    {items.length ? <><div className="insight-bars">{items.map(({ label, value }) =>
      <button type="button" key={label} aria-pressed={selected === label} onClick={() => setSelected(label)}>
        <span>{label}</span><span className="insight-track"><span style={{ width: 100 * value / max + '%' }} /></span><strong>{value}</strong>
      </button>)}</div>
      {active && <p className="insight-selection" role="status">{active.label} · {active.value}</p>}</> : <p>No data available yet.</p>}
  </Card>
}

function statusCounts(items, key = 'status') {
  const counts = new Map()
  for (const item of items) {
    const label = String(item[key] || 'Unknown').replaceAll('_', ' ')
    counts.set(label, (counts.get(label) || 0) + 1)
  }
  return [...counts].map(([label, value]) => ({ label, value }))
}

function ScheduledMatches({ tournament, registration, name, token }) {
  const result = useResource('/tournaments/' + tournament + '/fixtures?status=scheduled&limit=20', token)
  if (result.error) return null
  const upcoming = (result.data?.items || []).filter(match => match.sides.includes(registration) && match.scheduledAt && new Date(match.scheduledAt) >= new Date())
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)).slice(0, 4)
  return upcoming.map(match => <li key={match._id}><Link to={'/matches/' + match._id}>{name} · Round {match.round}</Link>
    <time dateTime={match.scheduledAt}>{new Date(match.scheduledAt).toLocaleString()}</time></li>)
}

export function PlayerInsights({ records, token }) {
  const items = records?.items || []
  const events = [...new Map(items.filter(item => item.status === 'approved').map(item => [item.tournament, item])).values()].slice(0, 3)
  const recent = [...items].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 5)
  return <div className="insight-grid">
    <DataBars title="Registration activity" description="Status of the latest loaded registrations." items={statusCounts(items)} />
    <Card className="insight-timeline"><h2>Recent activity</h2>{recent.length ? <ul>{recent.map(item =>
      <li key={item._id}><Link to="/registrations">{item.tournamentName}</Link><span>{item.status}</span>
        {item.updatedAt && <time dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleDateString()}</time>}</li>)}</ul> : <p>No registration activity yet.</p>}</Card>
    <Card className="insight-timeline"><h2>Upcoming matches</h2><ul>{events.map(item =>
      <ScheduledMatches key={item.tournament} tournament={item.tournament} registration={item._id} name={item.tournamentName} token={token} />)}</ul>
      {!events.length && <p>No approved tournaments yet.</p>}</Card>
  </div>
}

export function OrganizerInsights({ events }) {
  const upcoming = events.filter(event => new Date(event.start) >= new Date())
    .sort((a, b) => new Date(a.start) - new Date(b.start)).slice(0, 5)
  return <div className="insight-grid">
    <DataBars title="Tournament status" description="Your loaded tournaments by lifecycle status." items={statusCounts(events)} />
    <Card className="insight-timeline"><h2>Upcoming tournaments</h2>{upcoming.length ? <ul>{upcoming.map(event =>
      <li key={event._id}><Link to={'/organizer/tournaments/' + event.slug}>{event.name}</Link>
        <time dateTime={event.start}>{new Date(event.start).toLocaleDateString()}</time></li>)}</ul> : <p>No upcoming tournaments.</p>}</Card>
  </div>
}
