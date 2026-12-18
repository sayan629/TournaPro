import { Router } from 'express'
import { respond } from '../http.js'
import { roles, publicUser } from '../auth-models.js'
import { requireRole } from '../tokens.js'
import { choice, conflict, escapeRegex, forbidden, id, list, missing, object, paging, same, sports, text, uid } from '../competition/validation.js'
import { canManageTournament, isPublicTournament } from '../competition/tournaments.js'
import { codeActive, hasCodeAccess } from '../competition/access-codes.js'
import { statuses } from '../competition/tournament-rules.js'
import { reportCategories, reportStates, reportTargets } from './models.js'

const accountStatuses = ['active', 'inactive', 'suspended']
const publicReportFields = '_id reporter targetType target category description status createdAt updatedAt'
const userFields = '_id fullName email role status avatarUrl emailVerified createdAt updatedAt'
const teamFields = '-nameKey -revision -__v'
const tournamentFields = '-occupied -resumeStatus -fixtureRevision -__v'

export function guardAdminChange(actorId, target, fields, activeAdmins) {
  if (same(actorId, target._id) && (fields.status !== undefined || fields.role !== undefined)) conflict('You cannot change your own role or account status.')
  const losesAdmin = target.role === 'admin' && target.status === 'active' &&
    ((fields.role && fields.role !== 'admin') || (fields.status && fields.status !== 'active'))
  if (losesAdmin && activeAdmins <= 1) conflict('The platform must retain an active administrator.')
}

export function reportTransition(status, next) {
  const allowed = { pending: ['under_review', 'resolved', 'dismissed'], under_review: ['resolved', 'dismissed'] }
  if (!allowed[status]?.includes(next)) conflict('Invalid report status transition.')
}

export function tournamentDecision(event, action, now = new Date()) {
  if (action === 'approve') {
    if (['completed', 'cancelled', 'archived'].includes(event.status)) conflict('This tournament cannot be approved.')
    if (event.status !== 'suspended') return { moderation: 'approved' }
    const restored = event.resumeStatus === 'registration_open' && now >= event.closes ? 'registration_closed' : event.resumeStatus
    if (!restored || ['suspended', 'cancelled', 'archived'].includes(restored)) conflict('The previous tournament state is unavailable.')
    return { moderation: 'approved', status: restored, resumeStatus: undefined }
  }
  if (['completed', 'cancelled', 'archived'].includes(event.status)) conflict('This tournament cannot be moderated independently of its final history.')
  if (action === 'suspend') return { moderation: 'suspended', status: 'suspended', resumeStatus: event.status === 'suspended' ? event.resumeStatus : event.status }
  return { moderation: action === 'reject' ? 'rejected' : 'cancelled', status: 'cancelled', resumeStatus: undefined }
}

function search(query, fields) {
  if (query.q === undefined) return {}
  const regex = { $regex: escapeRegex(text(query.q, 'search', 100)), $options: 'i' }
  return { $or: fields.map(field => ({ [field]: regex })) }
}
function by(query, field, values) {
  return query[field] === undefined ? {} : { [field]: choice(query[field], values, field) }
}

export function createAdminRoutes({ database, models, accessCodes, authenticate, notify = async () => [], changed = () => {} }) {
  const { User, Team, Tournament, Report, AuditLog, AdminLock, Match, TournamentRegistration } = models
  const router = Router()
  router.use('/admin', authenticate, requireRole('admin'))

  async function audit(req, action, targetType, target, metadata, session) {
    await AuditLog.create([{ actor: uid(req), action, targetType, target, metadata }], { session })
  }

  async function adminTransaction(req, work) {
    return database.transaction(async session => {
      // Serialize administrator actions with changes to administrator credentials.
      await AdminLock.updateOne({ _id: 'users' }, { $inc: { revision: 1 } }, { session })
      if (!await User.exists({ _id: uid(req), role: 'admin', status: 'active' }).session(session)) forbidden()
      return work(session)
    })
  }

  router.get('/admin/overview', async (_req, res) => {
    const [users, activeUsers, teams, tournaments, registrations, matches, openReports] = await Promise.all([
      User.countDocuments(), User.countDocuments({ status: 'active' }), Team.countDocuments({ active: true }),
      Tournament.countDocuments(), TournamentRegistration.countDocuments(), Match.countDocuments(), Report.countDocuments({ open: true }),
    ])
    respond(res, { users, activeUsers, teams, tournaments, registrations, matches, openReports })
  })

  router.get('/admin/users', async (req, res) => {
    const params = paging(req.query, ['q', 'status', 'role'])
    respond(res, await list(User, { deletedAt: { $exists: false }, ...search(req.query, ['fullName', 'email']), ...by(req.query, 'role', roles),
      ...by(req.query, 'status', accountStatuses) }, params, undefined, userFields))
  })
  router.get('/admin/users/:userId', async (req, res) => {
    const user = await User.findById(id(req.params.userId), userFields).lean()
    if (!user) missing('User')
    respond(res, publicUser(user))
  })
  router.patch('/admin/users/:userId', async (req, res) => {
    const userId = id(req.params.userId)
    const input = object(req.body, ['role', 'status', 'reason'])
    const reason = text(input.reason, 'reason', 400)
    const fields = {
      ...(input.role !== undefined && { role: choice(input.role, roles, 'role') }),
      ...(input.status !== undefined && { status: choice(input.status, accountStatuses, 'status') }),
    }
    if (!Object.keys(fields).length) conflict('Provide a role or status change.')
    const user = await adminTransaction(req, async session => {
      const target = await User.findById(userId).session(session)
      if (!target) missing('User')
      if (target.deletedAt) conflict('Deleted accounts cannot be restored.')
      const activeAdmins = await User.countDocuments({ role: 'admin', status: 'active' }).session(session)
      guardAdminChange(uid(req), target, fields, activeAdmins)
      const before = { role: target.role, status: target.status }
      const after = { ...before, ...fields }
      if (before.role === after.role && before.status === after.status) conflict('Account already has this role and status.')
      await User.updateOne({ _id: userId }, { $set: fields, $inc: { sessionVersion: 1 } }, { session })
      await audit(req, 'user.changed', 'user', userId, { before, after, reason }, session)
      return User.findById(userId, userFields).session(session).lean()
    })
    respond(res, publicUser(user))
  })

  router.get('/admin/tournaments', async (req, res) => {
    const params = paging(req.query, ['q', 'sport', 'status'])
    respond(res, await list(Tournament, { ...search(req.query, ['name', 'slug']), ...by(req.query, 'sport', sports),
      ...by(req.query, 'status', statuses) }, params, undefined, tournamentFields))
  })
  router.patch('/admin/tournaments/:tournamentId/moderation', async (req, res) => {
    const tournament = id(req.params.tournamentId)
    const input = object(req.body, ['action', 'reason'])
    const action = choice(input.action, ['approve', 'reject', 'suspend', 'cancel'], 'moderation action')
    const reason = text(input.reason, 'moderation reason', 400)
    const result = await adminTransaction(req, async session => {
      const event = await Tournament.findOneAndUpdate({ _id: tournament }, { $inc: { fixtureRevision: 1 } },
        { session, returnDocument: 'after' }).select('+resumeStatus')
      if (!event) missing('Tournament')
      const before = { status: event.status, moderation: event.moderation }
      Object.assign(event, tournamentDecision(event, action))
      await event.save({ session })
      if (!codeActive(event) && accessCodes) await accessCodes.revoke(event, uid(req), session)
      await audit(req, 'tournament.' + action, 'tournament', tournament, { before, after: { status: event.status, moderation: event.moderation }, reason }, session)
      const update = { type: 'tournament.updated', tournament, status: event.status }
      return { event: await Tournament.findById(tournament, tournamentFields).session(session).lean(), update: { ...update, recipients: await notify(update, session) } }
    })
    await changed(result.update)
    respond(res, result.event)
  })

  router.get('/admin/teams', async (req, res) => {
    const params = paging(req.query, ['q', 'sport', 'active'])
    const filter = { ...search(req.query, ['name']), ...by(req.query, 'sport', sports) }
    if (req.query.active !== undefined) filter.active = choice(req.query.active, ['true', 'false'], 'active') === 'true'
    respond(res, await list(Team, filter, params, undefined, teamFields))
  })
  router.patch('/admin/teams/:teamId/moderation', async (req, res) => {
    const teamId = id(req.params.teamId)
    const input = object(req.body, ['action', 'reason'])
    const action = choice(input.action, ['suspend', 'restore'], 'moderation action')
    const reason = text(input.reason, 'moderation reason', 400)
    const updated = await adminTransaction(req, async session => {
      const team = await Team.findOneAndUpdate({ _id: teamId }, { $inc: { revision: 1 } }, { session, returnDocument: 'after' })
      if (!team) missing('Team')
      const active = action === 'restore'
      if (team.active === active) conflict('Team already has this status.')
      if (active && team.moderation !== 'suspended') conflict('Only a team suspended by moderation can be restored.')
      team.active = active
      team.moderation = active ? 'approved' : 'suspended'
      await team.save({ session })
      await audit(req, 'team.' + action, 'team', teamId, { active, reason }, session)
      return Team.findById(teamId, teamFields).session(session).lean()
    })
    respond(res, updated)
  })

  router.post('/reports', authenticate, async (req, res) => {
    const input = object(req.body, ['targetType', 'targetId', 'category', 'description'])
    const targetType = choice(input.targetType, reportTargets, 'report target')
    const target = id(input.targetId)
    const category = choice(input.category, reportCategories, 'report category')
    const description = text(input.description, 'description', 2000)
    const Model = { user: User, team: Team, tournament: Tournament }[targetType]
    const item = await Model.findById(target).lean()
    if (!item || (targetType === 'tournament' && !isPublicTournament(item) && !canManageTournament(req.auth.user, item) && !await hasCodeAccess(models, item, req.auth.user)) ||
        (targetType === 'team' && !item.active)) missing('Report target')
    if (targetType === 'user' && same(target, uid(req))) conflict('You cannot report your own account.')
    try {
      const report = await Report.create({ reporter: uid(req), targetType, target, category, description })
      const result = await Report.findById(report._id, publicReportFields).lean()
      respond(res, result, 201)
    } catch (error) {
      if (error.code === 11000) conflict('You already have an open report for this target.')
      throw error
    }
  })
  router.get('/reports/me', authenticate, async (req, res) => {
    respond(res, await list(Report, { reporter: uid(req) }, paging(req.query), undefined, publicReportFields))
  })
  router.get('/reports/:reportId', authenticate, async (req, res) => {
    const report = await Report.findOne({ _id: id(req.params.reportId), reporter: uid(req) }, publicReportFields).lean()
    if (!report) missing('Report')
    respond(res, report)
  })

  router.get('/admin/reports', async (req, res) => {
    const params = paging(req.query, ['status', 'category', 'targetType'])
    respond(res, await list(Report, { ...by(req.query, 'status', reportStates), ...by(req.query, 'category', reportCategories),
      ...by(req.query, 'targetType', reportTargets) }, params, undefined, '+decisionNote'))
  })
  router.patch('/admin/reports/:reportId', async (req, res) => {
    const reportId = id(req.params.reportId)
    const input = object(req.body, ['status', 'note'])
    const status = choice(input.status, reportStates, 'report status')
    const note = text(input.note, 'moderation note', 1000)
    const updated = await adminTransaction(req, async session => {
      const report = await Report.findById(reportId).session(session)
      if (!report) missing('Report')
      const before = report.status
      reportTransition(before, status)
      Object.assign(report, { status, open: status === 'under_review', reviewedBy: uid(req), decisionNote: note })
      await report.save({ session })
      await audit(req, 'report.changed', 'report', reportId, { before, status, note }, session)
      return Report.findById(reportId).select('+decisionNote').session(session).lean()
    })
    respond(res, updated)
  })
  router.get('/admin/audit', async (req, res) => {
    const params = paging(req.query, ['actor', 'targetType', 'targetId', 'action'])
    const filter = {
      ...(req.query.actor !== undefined && { actor: id(req.query.actor) }),
      ...(req.query.targetId !== undefined && { target: id(req.query.targetId) }),
      ...(req.query.targetType !== undefined && { targetType: choice(req.query.targetType, ['user', 'team', 'tournament', 'report'], 'target type') }),
      ...(req.query.action !== undefined && { action: text(req.query.action, 'action', 80) }),
    }
    respond(res, await list(AuditLog, filter, params))
  })
  return router
}
