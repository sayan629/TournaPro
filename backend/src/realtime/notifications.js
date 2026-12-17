import { Router } from 'express'
import { respond } from '../http.js'
import { choice, conflict, forbidden, id, list, missing, object, optionalAuth, paging, same, text, uid } from '../competition/validation.js'
import { visibleEvent } from '../matches/fixtures.js'

const persisted = new Set([
  'fixtures.published', 'fixture.scheduled', 'fixture.rescheduled', 'match.start', 'match.complete', 'match.cancel',
  'registration.changed', 'tournament.updated', 'announcement.published',
])

export function notificationRecipients(owner, registrations) {
  return [...new Set([owner, ...registrations.flatMap(item => [item.applicant, ...(item.participantUsers || [])])]
    .filter(Boolean).map(String))]
}

export function createNoticeWriter(models) {
  return async (update, session) => {
    if (!persisted.has(update.type)) return []
    const event = await models.Tournament.findById(update.tournament, 'owner').session(session).lean()
    if (!event) missing('Tournament')
    const filter = update.registration ? { _id: update.registration, tournament: update.tournament } :
      { tournament: update.tournament, status: 'approved' }
    const registrations = await models.TournamentRegistration.find(filter, 'applicant participantUsers').session(session).lean()
    const recipients = notificationRecipients(event.owner, registrations)
    const { recipients: _recipients, ...fields } = update
    if (recipients.length) await models.Notification.insertMany(recipients.map(recipient => ({ ...fields, recipient })), { session })
    return recipients
  }
}

export function createCommunicationRoutes({ database, models, authenticate, notify, changed = () => {} }) {
  const router = Router()
  router.get('/notifications', authenticate, async (req, res) => {
    const params = paging(req.query, ['unread'])
    const unread = req.query.unread === undefined ? false : choice(req.query.unread, ['true', 'false'], 'unread filter') === 'true'
    const result = await list(models.Notification, { recipient: uid(req), ...(unread && { readAt: null }) }, params, undefined, '-__v')
    respond(res, result)
  })
  router.patch('/notifications/:notificationId/read', authenticate, async (req, res) => {
    const read = choice(object(req.body, ['read']).read, [true, false], 'read state')
    const update = read ? { $set: { readAt: new Date() } } : { $unset: { readAt: '' } }
    const notice = await models.Notification.findOneAndUpdate({ _id: id(req.params.notificationId), recipient: uid(req) },
      update, { returnDocument: 'after' })
    if (!notice) missing('Notification')
    respond(res, notice)
  })
  router.get('/tournaments/:tournamentId/announcements', optionalAuth(authenticate), async (req, res) => {
    const tournament = id(req.params.tournamentId)
    await visibleEvent(models, tournament, req.auth?.user)
    respond(res, await list(models.Announcement, { tournament }, paging(req.query), undefined, '-__v'))
  })
  router.post('/tournaments/:tournamentId/announcements', authenticate, async (req, res) => {
    const tournament = id(req.params.tournamentId)
    const fields = object(req.body, ['title', 'body'])
    const title = text(fields.title, 'announcement title', 120), body = text(fields.body, 'announcement body', 4000)
    const { item, update } = await database.transaction(async session => {
      const event = await models.Tournament.findOneAndUpdate({ _id: tournament }, { $inc: { fixtureRevision: 1 } }, { session })
      if (!event) missing('Tournament')
      if (req.auth.user.role !== 'organizer' || !same(event.owner, uid(req))) forbidden()
      if (['draft', 'archived'].includes(event.status)) conflict('Announcements require a published tournament.')
      const [item] = await models.Announcement.create([{ tournament, title, body, author: uid(req) }], { session })
      const update = { type: 'announcement.published', tournament, announcement: String(item._id) }
      return { item, update: { ...update, recipients: await notify(update, session) } }
    })
    await changed(update)
    respond(res, item, 201)
  })
  return router
}
