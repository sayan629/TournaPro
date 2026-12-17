import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, Feedback, Input } from '../components'
import { CompetitionSelect } from '../competition/Fixtures'
import { canManageFixture } from '../competition/fixtureData'
import { displayDate } from '../discovery/tournaments'
import { emailKey } from '../management/teamData'
import { noticesFor } from './messageData'

export function Notifications({ user, notices, mark }) {
  const [unread, setUnread] = useState(false)
  const email = emailKey(user.email)
  const messages = noticesFor(notices, email)
  const unreadItems = messages.filter(item => !item.readBy.includes(email))
  const visible = unread ? unreadItems : messages
  return <div className="account-page">
    <div className="management-heading"><div><h1>Notifications</h1><p>{unreadItems.length} unread · Demo activity</p></div>
      <Button secondary disabled={!unreadItems.length} onClick={() => mark(unreadItems.map(item => item.id), true)}>Mark all as read</Button></div>
    <div className="sport-filters" role="group" aria-label="Notification filter">
      <Button secondary={unread} aria-pressed={!unread} onClick={() => setUnread(false)}>All notifications</Button>
      <Button secondary={!unread} aria-pressed={unread} onClick={() => setUnread(true)}>Unread only</Button>
    </div>
    <Card>{visible.length ? visible.map(item => {
      const read = item.readBy.includes(email)
      return <article key={item.id} className={'management-row notification-row' + (read ? ' is-read' : '')}>
        <div><Badge>{read ? 'Read' : 'Unread'}</Badge><p>{item.category} · {displayDate(item.date)}</p>
          <h2><Link to={item.href} onClick={() => mark([item.id], true)}>{item.title}</Link></h2><p>{item.body}</p></div>
        <Button secondary onClick={() => mark([item.id], !read)} aria-label={(read ? 'Mark unread: ' : 'Mark read: ') + item.title}>
          {read ? 'Mark unread' : 'Mark read'}
        </Button>
      </article>
    }) : <EmptyState title={unread ? 'You’re all caught up' : 'No notifications yet'}>Demo activity will appear here.</EmptyState>}</Card>
  </div>
}

function AnnouncementForm({ events, publish }) {
  const [slug, setSlug] = useState(events[0].slug)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const title = fields.get('title').trim(), body = fields.get('body').trim()
    if (!title || !body) { setError('Enter a title and message.'); return }
    publish({ slug, title, body })
    setError('')
    setNotice('Announcement published in this demo.')
    form.reset()
  }
  return <Card><h2>New announcement</h2><form className="account-form" onSubmit={submit}>
    <CompetitionSelect label="Announcement tournament" options={events.map(item => [item.slug, item.name])} value={slug} change={setSlug} />
    <Input id="announcement-title" name="title" label="Announcement title" maxLength={100} required />
    <label className="field">Message<textarea name="body" rows={5} maxLength={1200} required /></label>
    {error && <Feedback error>{error}</Feedback>}
    {notice && <Feedback>{notice}</Feedback>}
    <Button type="submit">Publish announcement</Button>
  </form></Card>
}

export function Announcements({ user, events, announcements, publish }) {
  const [params, setParams] = useSearchParams()
  const selected = params.get('tournament') || ''
  const manageable = events.filter(event => canManageFixture(user, event) && !['Draft', 'Cancelled', 'Suspended'].includes(event.status))
  const valid = announcements.filter(item => events.some(event => event.slug === item.slug) && (!selected || item.slug === selected))
  return <div className="public-wrap public-section competition-page">
    <h1>Tournament announcements</h1>
    <Card className="competition-filters">
      <CompetitionSelect label="Filter announcements by tournament" options={ [['', 'All tournaments'], ...events.map(item => [item.slug, item.name])] }
        value={selected} change={value => setParams(value ? { tournament: value } : {})} />
    </Card>
    <div className={manageable.length ? 'announcement-grid' : ''}>
      {manageable.length > 0 && <AnnouncementForm events={manageable} publish={publish} />}
      <Card><h2>Published announcements</h2>
        {valid.length ? valid.map(item => <article key={item.id} className="management-divider announcement-preview">
          <p>{events.find(event => event.slug === item.slug)?.name} · {displayDate(item.date)}</p>
          <h3><Link to={'/announcements/' + item.id}>{item.title}</Link></h3>
          <p>{item.body.length > 160 ? item.body.slice(0, 160) + '…' : item.body}</p>
        </article>) : <EmptyState title="No announcements">Choose another tournament or check back for updates.</EmptyState>}
      </Card>
    </div>
  </div>
}

export function AnnouncementDetails({ events, announcements }) {
  const { id } = useParams()
  const item = announcements.find(entry => entry.id === id)
  const event = events.find(entry => entry.slug === item?.slug)
  if (!event) return <div className="public-wrap public-section competition-page"><h1>Announcement unavailable</h1><Link to="/announcements">Browse announcements</Link></div>
  return <article className="public-wrap public-section competition-page">
    <Link to={'/announcements?tournament=' + event.slug}>← Tournament announcements</Link>
    <Card><p>{event.name} · {displayDate(item.date)}</p><h1>{item.title}</h1>
      <p>Published by {item.author}</p><p className="management-divider announcement-body">{item.body}</p></Card>
  </article>
}
