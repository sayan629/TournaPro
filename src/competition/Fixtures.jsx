import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Input, Table } from '../components'
import { displayDate, sports } from '../discovery/tournaments'
import { canManageFixture, fixtureIssue, fixtureStatuses, fixtureTime } from './fixtureData'
import './competition.css'

export function CompetitionSelect({ label, value, options, change }) {
  return <label className="field"><span>{label}</span><select aria-label={label} value={value} onChange={event => change(event.target.value)}>
    {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
  </select></label>
}

function FixtureEditor({ events, fixtures, fixture, selected, save, close }) {
  const [slug, setSlug] = useState(fixture?.slug || selected || events[0]?.slug || '')
  const [error, setError] = useState('')
  const event = events.find(item => item.slug === slug)
  function submit(submission) {
    submission.preventDefault()
    const fields = new FormData(submission.currentTarget)
    const reason = String(fields.get('reason') || '').trim()
    const next = {
      ...fixture, id: fixture?.id || crypto.randomUUID(), slug, sport: event.sport,
      round: String(fields.get('round')).trim(), group: String(fields.get('group')).trim(),
      sides: ['home', 'away'].map(key => String(fields.get(key)).trim()),
      start: String(fields.get('start')), venue: String(fields.get('venue')).trim(),
      status: 'Scheduled', scheduleNote: reason,
    }
    const issue = fixtureIssue(next, fixtures, event)
    if (issue || (fixture && !reason)) { setError(issue || 'Enter a reason for rescheduling.'); return }
    save(next)
    close()
  }
  if (!event) return <Feedback error>There are no eligible tournaments to schedule.</Feedback>
  return <Card>
    <h2>{fixture ? 'Reschedule match' : 'Schedule match'}</h2>
    <form className="account-form" onSubmit={submit}>
      {!fixture && <CompetitionSelect label="Tournament" options={events.map(item => [item.slug, item.name])} value={slug} change={setSlug} />}
      <div className="management-fields" key={slug}>
        <Input id="fixture-round" label="Round" name="round" defaultValue={fixture?.round || 'Group stage'} maxLength={60} required />
        <Input id="fixture-group" label="Group (optional)" name="group" defaultValue={fixture?.group} maxLength={20} />
        {['home', 'away'].map((side, index) =>
          <Input key={side} id={'fixture-' + side} label={index ? 'Participant 2' : 'Participant 1'} name={side}
            defaultValue={fixture?.sides[index]} list={'participants-' + slug} readOnly={Boolean(fixture)} maxLength={100} required />)}
        <datalist id={'participants-' + slug}>{(event.participants || []).map(name => <option key={name} value={name} />)}</datalist>
        <Input id="fixture-start" label="Date and time (venue time)" name="start" type="datetime-local" defaultValue={fixture?.start || event.start + 'T18:00'} required />
        <Input id="fixture-venue" label="Venue" name="venue" defaultValue={fixture?.venue || event.venue} maxLength={120} required />
      </div>
      {fixture && <Input id="fixture-reason" label="Reschedule reason" name="reason" maxLength={300} required />}
      {error && <Feedback error>{error}</Feedback>}
      <div className="account-actions"><Button type="submit">{fixture ? 'Save reschedule' : 'Save fixture'}</Button><Button type="button" secondary onClick={close}>Discard changes</Button></div>
    </form>
  </Card>
}

export function Fixtures({ events, fixtures, user, saveFixture }) {
  const [params, setParams] = useSearchParams()
  const [filters, setFilters] = useState({})
  const [editor, setEditor] = useState(false)
  const [notice, setNotice] = useState('')
  const selected = params.get('tournament') || ''
  const manageable = events.filter(event => canManageFixture(user, event) && !['Draft', 'Completed', 'Cancelled', 'Suspended'].includes(event.status))
  const source = fixtures.filter(item => events.some(event => event.slug === item.slug) && (!selected || item.slug === selected))
  const matches = source.filter(item => ['sport', 'round', 'group', 'status', 'date'].every(key =>
    !filters[key] || (key === 'date' ? item.start.slice(0, 10) : item[key]) === filters[key]
  )).sort((a, b) => a.start.localeCompare(b.start))
  const days = [...new Set(source.map(item => item.start.slice(0, 10)))].sort().slice(0, 7)
  const update = key => value => setFilters(current => ({ ...current, [key]: value }))
  const options = key => [...new Set(source.map(item => item[key]).filter(Boolean))].sort().map(value => [value, value])
  return <div className="public-wrap public-section competition-page">
    <div className="management-heading"><div><h1>Fixture management</h1><p>Browse matches and their venue-local start times. <Link to="/matches">Match centre</Link></p></div>
      {manageable.length > 0 && <Button onClick={() => setEditor(true)}>Schedule match</Button>}
    </div>
    {notice && <Feedback>{notice}</Feedback>}
    {editor && <FixtureEditor events={manageable} fixtures={fixtures} selected={manageable.some(event => event.slug === selected) ? selected : ''}
      save={item => { saveFixture(item); setNotice('Fixture scheduled in the demo workspace.') }} close={() => setEditor(false)} />}
    <Card className="competition-filters">
      <CompetitionSelect label="Tournament filter" value={selected} options={ [['', 'All tournaments'], ...events.map(item => [item.slug, item.name])] }
        change={value => { setFilters({}); setParams(value ? { tournament: value } : {}) }} />
      <CompetitionSelect label="Sport" value={filters.sport || ''} options={ [['', 'All sports'], ...sports.map(([name]) => [name, name])] } change={update('sport')} />
      <CompetitionSelect label="Round filter" value={filters.round || ''} options={ [['', 'All rounds'], ...options('round')] } change={update('round')} />
      <CompetitionSelect label="Group filter" value={filters.group || ''} options={ [['', 'All groups'], ...options('group')] } change={update('group')} />
      <CompetitionSelect label="Status filter" value={filters.status || ''} options={ [['', 'All statuses'], ...fixtureStatuses.map(value => [value, value])] } change={update('status')} />
      <Input id="fixture-date-filter" label="Date filter" type="date" value={filters.date || ''} onChange={event => update('date')(event.target.value)} />
    </Card>
    {days.length > 0 && <div className="fixture-calendar" role="group" aria-label="Match dates">
      {days.map(date => <button className="animate-pop" key={date} aria-pressed={filters.date === date} onClick={() => update('date')(filters.date === date ? '' : date)}>
        <span>{displayDate(date)}</span><strong>{source.filter(item => item.start.startsWith(date)).length}</strong>
      </button>)}
    </div>}
    <Card className="competition-table">
      {matches.length ? <Table columns={['Round / group', 'Match', 'Date and time', 'Venue', 'Status', 'Details']} rows={matches.map(item => [
        item.round + (item.group ? ' · ' + item.group : ''), item.sides.join(' vs '), fixtureTime(item.start), item.venue,
        <Badge key={item.id}>{item.status}</Badge>, <Link key={item.id} to={'/matches/' + item.id} aria-label={'View match: ' + item.sides.join(' vs ')}>View match</Link>,
      ])} /> : <EmptyState title="No matching fixtures">Change the filters or schedule a match for an eligible tournament.</EmptyState>}
    </Card>
  </div>
}

export function MatchDetails({ user, events, fixtures, saveFixture, renderScore }) {
  const { id } = useParams()
  const [action, setAction] = useState('')
  const [notice, setNotice] = useState('')
  const fixture = fixtures.find(item => item.id === id)
  const event = events.find(item => item.slug === fixture?.slug)
  if (!event || !fixture) return <div className="public-wrap public-section"><h1>Match unavailable</h1><Link to="/fixtures">Browse fixtures</Link></div>
  const manager = canManageFixture(user, event)
  const editable = manager && ['Scheduled', 'Postponed'].includes(fixture.status)
  const active = !['Cancelled', 'Completed', 'Suspended'].includes(event.status)
  function cancel(submission) {
    submission.preventDefault()
    const reason = new FormData(submission.currentTarget).get('reason').trim()
    if (!reason) { setNotice('Enter a cancellation reason.'); return }
    saveFixture({ ...fixture, status: 'Cancelled', scheduleNote: reason })
    setNotice('Match cancelled in the demo workspace.')
    setAction('')
  }
  return <div className="public-wrap public-section competition-page">
    <Link to={'/fixtures?tournament=' + event.slug}>← Tournament fixtures</Link>
    <div><Badge>{fixture.status}</Badge><h1>{fixture.sides.join(' vs ')}</h1><p>{event.name} · {fixture.round}{fixture.group && ' · Group ' + fixture.group}</p></div>
    <Card className="management-heading">
      <div><h2>Match details</h2><p>{fixtureTime(fixture.start)} · {fixture.venue}</p>{fixture.scheduleNote && <p>Schedule note: {fixture.scheduleNote}</p>}</div>
      {editable && active && <div className="account-actions"><Button secondary onClick={() => setAction('reschedule')}>Reschedule</Button>
        <Button secondary onClick={() => setAction('cancel')}>Cancel match</Button></div>}
    </Card>
    {notice && <Feedback>{notice}</Feedback>}
    {action === 'reschedule' && editable && <FixtureEditor events={[event]} fixtures={fixtures} fixture={fixture}
      save={item => { saveFixture(item); setNotice('Match rescheduled.') }} close={() => setAction('')} />}
    {action === 'cancel' && editable && <Card><h2>Cancel this match?</h2><form className="account-form" onSubmit={cancel}>
      <Input id="fixture-cancel-reason" label="Cancellation reason" name="reason" required maxLength={300} />
      <div className="account-actions"><Button type="submit">Confirm cancellation</Button><Button type="button" secondary onClick={() => setAction('')}>Keep match</Button></div>
    </form></Card>}
    {renderScore?.(fixture, event, manager && (active || (event.status === 'Completed' && fixture.status === 'Completed')))}
  </div>
}
