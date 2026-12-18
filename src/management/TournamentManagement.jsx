import { useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Input, Table } from '../components'
import { displayDate, sports } from '../discovery/tournaments'
import { emailKey } from './teamData'
import { configDefaults, configurationIssue, draftDefaults, formatsFor, publishStatus, sportSettings, tournamentActions } from './tournamentData'

const steps = ['Basic information', 'Competition', 'Registration', 'Schedule', 'Review']

function Select({ label, value, options, change }) {
  const id = useId()
  return <label className="field" htmlFor={id}>{label}<select id={id} aria-label={label} value={value} onChange={event => change(event.target.value)}>
    {options.map(option => <option key={option}>{option}</option>)}
  </select></label>
}

function TextArea({ label, value, change, required }) {
  return <label className="field">{label}<textarea rows={3} required={required} maxLength={600}
    value={value} onChange={event => change(event.target.value)} /></label>
}

function TournamentConfig({ event }) {
  return <dl className="management-fields management-summary">
    <div><dt>Sport and format</dt><dd>{event.sport} · {event.format}</dd></div>
    <div><dt>Visibility</dt><dd>{event.visibility}</dd></div>
    <div><dt>Entry type</dt><dd>{event.entryType} · {event.capacity} places</dd></div>
    {event.entryType === 'Team' && <div><dt>Roster size</dt><dd>{event.minRoster}–{event.maxRoster} players</dd></div>}
    <div><dt>Registration window</dt><dd>{displayDate(event.opens)} – {displayDate(event.closes)}</dd></div>
    <div><dt>Tournament dates</dt><dd>{displayDate(event.start)} – {displayDate(event.end)}</dd></div>
    <div><dt>Venue and timezone</dt><dd>{event.venue} · {event.location} · {event.timezone}</dd></div>
    {sportSettings[event.sport].fields.filter(([key]) => key !== 'rounds' || event.format === 'Swiss').map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{event.config[key]}</dd></div>)}
    {event.rules && <div><dt>Eligibility and rules</dt><dd>{event.rules}</dd></div>}
  </dl>
}

export function TournamentWizard({ user, events, saveEvent, live = false }) {
  const { slug } = useParams()
  const event = events.find(item => item.slug === slug && item.owner === emailKey(user.email))
  if (slug && event?.status !== 'Draft') return <Unavailable />
  return <Wizard key={slug || 'new'} event={event} user={user} saveEvent={saveEvent} live={live} />
}

function Wizard({ event, user, saveEvent, live }) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState(() => event || (live ? {
    ...draftDefaults, ...Object.fromEntries(['opens','closes','start','end'].map((key, i) => [key, new Date(Date.now() + (i + 1) * 86400000).toISOString().slice(0, 10)])),
  } : draftDefaults))
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const set = key => value => setDraft(current => ({ ...current, [key]: value }))
  const setConfig = key => value => setDraft(current => ({ ...current, config: { ...current.config, [key]: value } }))
  const settings = sportSettings[draft.sport]

  function field(key, label, props = {}) {
    return <Input id={'event-' + key} label={label} value={draft[key]} onChange={event => set(key)(event.target.value)} required {...props} />
  }

  function changeSport(sport) {
    setDraft(current => ({ ...current, sport, format: formatsFor(sport).includes(current.format) ? current.format : formatsFor(sport)[0], entryType: sportSettings[sport].types[0], minRoster: sport === 'Cricket' ? 11 : 2, config: configDefaults(sport) }))
  }

  async function submit(event) {
    event.preventDefault()
    const issue = configurationIssue(draft, step)
    if (issue) { setError(issue); return }
    setError('')
    if (step < steps.length - 1) { setStep(step + 1); return }
    const action = event.nativeEvent.submitter?.value
    const slug = draft.slug || (draft.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tournament') + '-' + crypto.randomUUID().slice(0, 8)
    const payload = {
      ...draft, slug, name: draft.name.trim(), description: draft.description.trim(), venue: draft.venue.trim(), location: draft.location.trim(),
      owner: emailKey(user.email), organizer: user.name, updated: new Date().toISOString().slice(0, 10),
      status: action === 'publish' ? publishStatus(draft) : 'Draft',
    }
    if (live) {
      setBusy(true)
      try { if ((await saveEvent(payload, action))?.navigated) return }
      catch (error) { setError(error.message); setBusy(false); return }
    } else saveEvent(payload)
    navigate('/organizer/tournaments/' + slug)
  }

  return <div className="account-page management-form">
    <Link to="/organizer">← Tournament management</Link><h1>{event ? 'Edit tournament draft' : 'Create tournament wizard'}</h1>
    <ol className="wizard-steps" aria-label="Wizard steps">{steps.map((label, index) => <li key={label} aria-current={step === index ? 'step' : undefined}>
      <span>Step {index + 1}</span>{label}
    </li>)}</ol>
    <Card><h2>{steps[step]}</h2>
      <form className="account-form" onSubmit={submit}>
        {step === 0 && <>
          <div className="management-fields">
            {field('name', 'Tournament name', { maxLength: 90 })}
            <Select label="Sport" value={draft.sport} options={sports.map(([sport]) => sport)} change={changeSport} />
            <Select label="Visibility" value={draft.visibility} options={['Public', 'Private']} change={set('visibility')} />
          </div>
          <TextArea label="Tournament description" value={draft.description} change={set('description')} required />
        </>}
        {step === 1 && <div className="management-fields">
          <Select label="Tournament format" value={draft.format} options={formatsFor(draft.sport)} change={set('format')} />
          <Select label="Participation type" value={draft.entryType} options={settings.types} change={set('entryType')} />
          {settings.fields.filter(([key]) => key !== 'rounds' || draft.format === 'Swiss').map(([key, label, , range, max]) => Array.isArray(range) ?
            <Select key={key} label={label} value={draft.config[key]} options={range} change={setConfig(key)} /> :
            <Input key={key} id={'sport-' + key} label={label} value={draft.config[key]} required type={range ? 'number' : 'text'}
              min={range} max={max} maxLength={80} onChange={event => setConfig(key)(event.target.value)} />)}
        </div>}
        {step === 2 && <>
          <div className="management-fields">
            {field('capacity', 'Entry capacity', { type: 'number', min: 2, max: draft.sport === 'Chess' ? 64 : 256 })}
            {field('opens', live ? 'Registration opens (UTC)' : 'Registration opens', { type: 'date' })}
            {field('closes', live ? 'Registration closes (UTC)' : 'Registration closes', { type: 'date' })}
            {draft.entryType === 'Team' && <>
              {field('minRoster', 'Minimum roster size', { type: 'number', min: 1, max: 100 })}
              {field('maxRoster', 'Maximum roster size', { type: 'number', min: 1, max: 100 })}
            </>}
          </div>
          <TextArea label="Eligibility and rules" value={draft.rules} change={set('rules')} />
        </>}
        {step === 3 && <div className="management-fields">
          {field('location', 'City or online region', { maxLength: 80 })}
          {field('venue', 'Venue or online platform', { maxLength: 100 })}
          {field('start', live ? 'Tournament starts (UTC)' : 'Tournament starts', { type: 'date' })}
          {field('end', live ? 'Tournament ends (UTC)' : 'Tournament ends', { type: 'date' })}
          <Select label="Timezone" value={draft.timezone} options={['Asia/Kolkata', 'Europe/London', 'America/New_York', 'UTC']} change={set('timezone')} />
        </div>}
        {step === 4 && <><p>{draft.name} · {draft.description}</p><TournamentConfig event={draft} /></>}
        {error && <Feedback error>{error}</Feedback>}
        <div className="account-actions management-divider">
          {step > 0 && <Button type="button" secondary onClick={() => { setStep(step - 1); setError('') }}>Back</Button>}
          {step < 4 ? <Button type="submit">Continue</Button> : <>
            <Button disabled={busy} type="submit" value="draft" secondary>Save draft</Button>
            <Button disabled={busy} type="submit" value="publish">Publish tournament</Button>
          </>}
        </div>
      </form>
    </Card>
  </div>
}

export function TournamentManagement({ user, events }) {
  const [query, setQuery] = useState('')
  const [sport, setSport] = useState('All sports')
  const owned = events.filter(event => event.owner === emailKey(user.email))
  const visible = owned.filter(event => event.name.toLowerCase().includes(query.trim().toLowerCase()) && (sport === 'All sports' || sport === event.sport))
  return <div className="account-page">
    <div className="management-heading"><h1>Tournament management</h1><Link className="button animate-pop" to="/organizer/tournaments/new">Create tournament</Link></div>
    <div className="management-grid management-metrics">
      <Card><p>My tournaments</p><strong>{owned.length}</strong></Card>
      <Card><p>Registration open</p><strong>{owned.filter(event => event.status === 'Registration open').length}</strong></Card>
      <Card><p>Drafts</p><strong>{owned.filter(event => event.status === 'Draft').length}</strong></Card>
    </div>
    <Card><div className="management-fields">
      <Input id="managed-query" type="search" label="Filter tournaments" value={query} onChange={event => setQuery(event.target.value)} />
      <Select label="Sport" value={sport} options={['All sports', ...sports.map(([name]) => name)]} change={setSport} />
    </div></Card>
    <Card className="management-table">
      {visible.length ? <Table columns={['Tournament', 'Sport', 'Start date', 'Capacity', 'Status', 'Actions']}
        rows={visible.map(event => [event.name, event.sport, displayDate(event.start), event.capacity, event.status,
          <Link key={event.slug} to={'/organizer/tournaments/' + event.slug} aria-label={'Manage ' + event.name}>Manage</Link>])} /> :
        <EmptyState title="No tournaments found">Create a tournament or change the filters.</EmptyState>}
    </Card>
  </div>
}

function Unavailable() {
  return <div className="account-page"><h1>Tournament unavailable</h1><p>Check the tournament address or return to your organizer workspace.</p><Link to="/organizer">Tournament management</Link></div>
}

export function ManagedTournament({ user, events, saveEvent }) {
  const { slug } = useParams()
  const [pending, setPending] = useState(null)
  const event = events.find(item => item.slug === slug && item.owner === emailKey(user.email))
  if (!event) return <Unavailable />
  const base = '/organizer/tournaments/' + slug

  function transition(action) {
    let status = action
    if (action === 'publish') status = publishStatus(event)
    if (action === 'resume') status = event.resumeStatus || publishStatus(event)
    saveEvent({ ...event, status, resumeStatus: status === 'Suspended' ? event.status : undefined, updated: new Date().toISOString().slice(0, 10) })
    setPending(null)
  }

  return <div className="account-page">
    <Link to="/organizer">← Tournament management</Link>
    <Card className="management-heading">
      <div><Badge>{event.status}</Badge><h1>{event.name}</h1><p>{event.description}</p></div>
      {event.status === 'Draft' && <Link className="button animate-pop secondary" to={base + '/edit'}>Edit draft</Link>}
      {event.visibility === 'Public' && event.status !== 'Draft' && <Link className="button animate-pop secondary" to={'/tournaments/' + slug}>View public page</Link>}
    </Card>
    {event.status !== 'Draft' && <div className="account-actions"><Link className="button animate-pop" to={base + '/registrations'}>Review registrations</Link><Link className="button animate-pop secondary" to={'/fixtures?tournament=' + slug}>Manage fixtures</Link></div>}
    <Card><h2>Tournament configuration</h2><TournamentConfig event={event} /></Card>
    <Card><h2>Tournament status</h2>
      <div className="account-actions">
        {tournamentActions(event.status).map(([label, action]) => <Button key={action} secondary type="button" onClick={() => setPending({ label, action })}>{label}</Button>)}
        {!tournamentActions(event.status).length && <p>There are no status changes available.</p>}
      </div>
      {pending && <div className="management-divider account-actions">
        <p>{pending.label} in the demo workspace?</p>
        <Button onClick={() => transition(pending.action)}>Confirm</Button><Button secondary onClick={() => setPending(null)}>Keep current status</Button>
      </div>}
    </Card>
  </div>
}
