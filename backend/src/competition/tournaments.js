import { Router } from 'express'
import { respond } from '../http.js'
import { requireRole } from '../tokens.js'
import { choice, conflict, escapeRegex, fail, forbidden, id, list, missing, object, optionalAuth, paging, same, sports, text, uid } from './validation.js'
import { isoTime, nextStatus, publishState, statuses, tournamentFields } from './tournament-rules.js'
import { hasCodeAccess, codeActive } from './access-codes.js'

export const publicStatuses = ['upcoming', 'registration_open', 'registration_closed', 'ongoing', 'completed', 'cancelled']
export const canManageTournament = (user, event) => Boolean(user && (user.role === 'admin' ||
  (user.role === 'organizer' && same(user._id, event.owner))))
export const isPublicTournament = event => event.visibility === 'public' && publicStatuses.includes(event.status)

function clean(event) {
  const { occupied: _occupied, resumeStatus: _resume, __v: _version, ...view } = event.toObject ? event.toObject() : event
  return view
}

export function createTournamentRoutes({ Tournament, models, accessCodes, authenticate, database, notify = async () => [], changed = () => {}, clock = () => new Date() }) {
  const router = Router()
  const managerRole = requireRole('organizer', 'admin')

  async function writable(req, fields, extra = {}, session) {
    try {
      const result = await Tournament.findOneAndUpdate({
        _id: id(req.params.tournamentId), ...(req.auth.user.role !== 'admin' && { owner: uid(req) }), ...extra,
      }, fields, { returnDocument: 'after', runValidators: true, session })
      if (result) return result
      const event = await Tournament.findById(req.params.tournamentId).lean()
      if (!event) missing('Tournament')
      if (!canManageTournament(req.auth.user, event)) forbidden()
      conflict('Tournament state changed. Refresh before retrying.')
    } catch (error) {
      if (error.code === 11000) conflict('This tournament slug is already in use.')
      throw error
    }
  }

  async function changeStatus(req, fields, extra, publish = false) {
    if (!database) return writable(req, fields, extra)
    const work = async session => {
      const event = await writable(req, fields, extra, session)
      if (publish && accessCodes) await accessCodes.generate(event, uid(req), session)
      if (!codeActive(event) && accessCodes) await accessCodes.revoke(event, uid(req), session)
      const update = { type: 'tournament.updated', tournament: String(event._id), status: event.status }
      return { event, update: { ...update, recipients: await notify(update, session) } }
    }
    const { event, update } = await (publish && accessCodes ? accessCodes.retry(work) : database.transaction(work))
    await changed(update)
    return event
  }

  router.get('/', optionalAuth(authenticate), async (req, res) => {
    const params = paging(req.query, ['sport', 'status', 'location', 'q', 'date', 'sort', 'mine'])
    const query = req.query
    if (query.mine !== undefined) choice(query.mine, ['true'], 'mine filter')
    if (query.mine === 'true' && !req.auth) fail(401, 'AUTH_REQUIRED', 'Authentication is required.')
    const filter = query.mine === 'true' ? { owner: uid(req) } : { visibility: 'public', status: { $in: publicStatuses } }
    if (query.sport !== undefined) filter.sport = choice(query.sport, sports, 'sport')
    if (query.status !== undefined) filter.status = choice(query.status, query.mine ? statuses : publicStatuses, 'status')
    if (query.location !== undefined) filter.location = { $regex: '^' + escapeRegex(text(query.location, 'location', 120)) + '$', $options: 'i' }
    if (query.q !== undefined) filter.name = { $regex: escapeRegex(text(query.q, 'search', 80)), $options: 'i' }
    if (query.date !== undefined) filter.end = { $gte: isoTime(query.date, 'date filter') }
    const sort = query.sort === undefined ? 'start' : choice(query.sort, ['start', 'updated'], 'sort order')
    respond(res, await list(Tournament, filter, params, sort === 'updated' ? { updatedAt: -1, _id: -1 } : { start: 1, _id: 1 }, '-__v'))
  })

  router.post('/', authenticate, managerRole, async (req, res) => {
    try {
      const event = await Tournament.create({ ...tournamentFields(req.body), owner: uid(req) })
      respond(res, clean(event), 201)
    } catch (error) {
      if (error.code === 11000) conflict('This tournament slug is already in use.')
      throw error
    }
  })

  router.get('/:tournamentId', optionalAuth(authenticate), async (req, res) => {
    const value = req.params.tournamentId
    const filter = /^[a-f0-9]{24}$/i.test(value) ? { $or: [{ _id: value }, { slug: value }] } : { slug: text(value, 'slug', 80) }
    const event = await Tournament.findOne(filter).lean()
    if (!event || (!isPublicTournament(event) && !canManageTournament(req.auth?.user, event) && !(models && await hasCodeAccess(models, event, req.auth?.user)))) missing('Tournament')
    respond(res, clean(event))
  })

  router.put('/:tournamentId', authenticate, managerRole, async (req, res) => {
    const fields = tournamentFields(req.body)
    const { minRoster: _min, maxRoster: _max, ...rest } = fields
    const update = fields.entryType === 'team' ? { $set: fields } : { $set: rest, $unset: { minRoster: '', maxRoster: '' } }
    const updated = await writable(req, update, { status: 'draft' })
    respond(res, clean(updated))
  })

  router.post('/:tournamentId/publish', authenticate, managerRole, async (req, res) => {
    object(req.body, [])
    const event = await Tournament.findById(id(req.params.tournamentId)).lean()
    if (!event) missing('Tournament')
    if (!canManageTournament(req.auth.user, event)) forbidden()
    if (event.status !== 'draft') conflict('Only a draft can be published.')
    const updated = await changeStatus(req, { status: publishState(event, clock()) }, { status: 'draft', updatedAt: event.updatedAt }, true)
    respond(res, clean(updated))
  })

  router.patch('/:tournamentId/status', authenticate, managerRole, async (req, res) => {
    const target = choice(object(req.body, ['status']).status, statuses, 'status')
    const event = await Tournament.findById(id(req.params.tournamentId)).select('+resumeStatus').lean()
    if (!event) missing('Tournament')
    if (!canManageTournament(req.auth.user, event)) forbidden()
    if (event.moderation === 'suspended') forbidden()
    const status = nextStatus(event, target, clock())
    const fields = status === 'suspended' ? { $set: { status, resumeStatus: event.status } } :
      { $set: { status }, $unset: { resumeStatus: '' } }
    respond(res, clean(await changeStatus(req, fields, { status: event.status, updatedAt: event.updatedAt })))
  })
  return router
}
