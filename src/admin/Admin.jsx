import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Input, Table } from '../components'
import { CompetitionSelect } from '../competition/Fixtures'
import { displayDate } from '../discovery/tournaments'
import { roles } from '../account/roles'

const sections = [
  ['/admin', 'Overview'], ['/admin/users', 'Users'], ['/admin/tournaments', 'Tournaments'],
  ['/admin/reports', 'Reports'], ['/admin/audit', 'Audit log'],
]

export function AdminLayout() {
  return <div className="account-page admin-workspace">
    <nav className="admin-nav" aria-label="Administration sections">
      {sections.map(([to, label]) => <NavLink key={to} to={to} end>{label}</NavLink>)}
    </nav>
    <Outlet />
  </div>
}

function AdminConfirmation({ selection, confirm, close }) {
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    const reason = new FormData(event.currentTarget).get('reason').trim()
    if (!reason) { setError('Enter a reason for the audit log.'); return }
    confirm(selection, reason)
    close()
  }
  return <Card><h2>{selection.action}</h2><p>{selection.target}</p><form className="account-form management-divider" onSubmit={submit}>
    <Input id="moderation-reason" name="reason" label="Moderation reason" required maxLength={300} />
    {error && <Feedback error>{error}</Feedback>}
    <div className="account-actions"><Button type="submit">Confirm action</Button><Button type="button" secondary onClick={close}>Cancel</Button></div>
  </form></Card>
}

export function AdminOverview({ accounts, events, teams, reports, audit }) {
  const active = events.filter(event => ['Registration open', 'Ongoing', 'Upcoming'].includes(event.status)).length
  return <div className="account-page"><h1>Platform administration</h1><p>Platform overview · Demo data</p>
    <div className="admin-metrics">
      {[['Total users', accounts.length], ['Active tournaments', active], ['Total teams', teams.length], ['Open reports', reports.filter(item => item.status === 'Open').length]].map(([label, number]) =>
        <Card key={label}><p>{label}</p><strong>{number}</strong></Card>)}
    </div>
    <Card><h2>Recent platform activity</h2>
      {audit.slice(0, 5).map(item => <div key={item.id} className="management-row management-divider">
        <div><strong>{item.action}</strong><p>{item.target} · {item.actor}</p></div><p>{displayDate(item.date)}</p>
      </div>)}
      <div className="management-divider"><Link to="/admin/audit">Open audit log</Link></div>
    </Card>
  </div>
}

export function AdminUsers({ accounts, user, change }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [selection, setSelection] = useState(null)
  const visible = accounts.filter(item => (!status || item.status === status) &&
    (item.name + ' ' + item.email).toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="account-page">
    <h1>User management</h1>
    <Card><div className="management-fields">
      <Input id="admin-user-search" label="Search users" type="search" value={query} onChange={event => setQuery(event.target.value)} />
      <CompetitionSelect label="Account status" value={status} options={ [['', 'All accounts'], ['Active', 'Active'], ['Suspended', 'Suspended']] } change={setStatus} />
    </div></Card>
    {selection && <AdminConfirmation key={selection.id} selection={selection} confirm={change} close={() => setSelection(null)} />}
    <Card className="competition-table">
      {visible.length ? <Table columns={['Name', 'Email', 'Role', 'Status', 'Action']} rows={visible.map(item => [
        item.name, item.email, roles[item.role], <Badge key={item.email}>{item.status}</Badge>,
        item.email === user.email.toLowerCase() || item.role === 'admin' ? 'Protected account' :
          <Button key={item.email} secondary aria-label={(item.status === 'Active' ? 'Suspend ' : 'Reactivate ') + item.email}
            onClick={() => setSelection({ id: item.email, target: item.email, status: item.status === 'Active' ? 'Suspended' : 'Active',
              action: item.status === 'Active' ? 'Suspend account' : 'Reactivate account' })}>{item.status === 'Active' ? 'Suspend' : 'Reactivate'}</Button>,
      ])} /> : <EmptyState title="No users match">Change the search or account status.</EmptyState>}
    </Card>
  </div>
}

export function AdminTournaments({ events, moderation, change }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [selection, setSelection] = useState(null)
  const visible = events.filter(event => (!filter || (moderation[event.slug] || 'Listed') === filter) &&
    event.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="account-page">
    <h1>Tournament moderation</h1>
    <Card><div className="management-fields">
      <Input id="moderation-search" label="Search tournaments" type="search" value={query} onChange={event => setQuery(event.target.value)} />
      <CompetitionSelect label="Moderation status" value={filter} options={ [['', 'All statuses'], ...['Listed', 'Pending review', 'Reported', 'Hidden'].map(item => [item, item])] } change={setFilter} />
    </div></Card>
    {selection && <AdminConfirmation key={selection.id + selection.action} selection={selection} confirm={change} close={() => setSelection(null)} />}
    {visible.length ? <div className="management-grid registration-grid">{visible.map(event => {
      const state = moderation[event.slug] || 'Listed'
      return <Card key={event.slug}>
        <div className="management-row"><h2>{event.name}</h2><Badge>{state}</Badge></div><p>{event.sport} · {event.status} · {event.organizer}</p>
        <div className="account-actions management-divider">
          {state !== 'Hidden' && <Button secondary aria-label={'Hide ' + event.name}
            onClick={() => setSelection({ id: event.slug, target: event.name, action: 'Hide tournament listing', status: 'Hidden' })}>Hide listing</Button>}
          {state !== 'Listed' && <Button aria-label={(state === 'Hidden' ? 'Restore ' : 'Approve ') + event.name}
            onClick={() => setSelection({ id: event.slug, target: event.name, action: state === 'Hidden' ? 'Restore tournament listing' : 'Approve tournament listing', status: 'Listed' })}>
            {state === 'Hidden' ? 'Restore listing' : 'Approve listing'}
          </Button>}
        </div>
      </Card>
    })}</div> : <Card><EmptyState title="No tournaments match">Change the moderation filter or search.</EmptyState></Card>}
  </div>
}

export function AdminReports({ reports, change }) {
  const [status, setStatus] = useState('Open')
  const [selection, setSelection] = useState(null)
  const visible = reports.filter(item => !status || item.status === status)
  return <div className="account-page">
    <h1>Moderation reports</h1>
    <Card><CompetitionSelect label="Report status" value={status} options={ [['', 'All reports'], ...['Open', 'Resolved', 'Dismissed'].map(item => [item, item])] } change={setStatus} /></Card>
    {selection && <AdminConfirmation key={selection.id + selection.action} selection={selection} confirm={change} close={() => setSelection(null)} />}
    {visible.length ? visible.map(item => <Card key={item.id}><div className="management-row"><h2>{item.title}</h2><Badge>{item.status}</Badge></div>
      <p>{item.category} · {item.target}</p><p className="management-divider">{item.body}</p>
      {item.reason && <p>Decision: {item.reason}</p>}
      {item.status === 'Open' && <div className="account-actions management-divider">
        <Button onClick={() => setSelection({ id: item.id, target: item.title, status: 'Resolved', action: 'Resolve report' })}>Resolve</Button>
        <Button secondary onClick={() => setSelection({ id: item.id, target: item.title, status: 'Dismissed', action: 'Dismiss report' })}>Dismiss</Button>
      </div>}
    </Card>) : <Card><EmptyState title="No reports with this status">Choose another report filter.</EmptyState></Card>}
  </div>
}

export function AuditLog({ audit }) {
  const [query, setQuery] = useState('')
  const entries = audit.filter(item => [item.action, item.actor, item.target, item.reason].some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
  return <div className="account-page"><h1>Audit log</h1><Card><Input id="audit-search" label="Search audit log" type="search" value={query} onChange={event => setQuery(event.target.value)} /></Card>
    <Card className="competition-table">{entries.length ? <Table columns={['Date', 'Actor', 'Action', 'Target', 'Reason']}
      rows={entries.map(item => [displayDate(item.date), item.actor, item.action, item.target, item.reason || '—'])} /> :
      <EmptyState title="No audit entries match">Try another search.</EmptyState>}</Card>
  </div>
}
