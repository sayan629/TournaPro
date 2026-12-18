import { Router } from 'express'
import { respond } from '../http.js'
import { requireRole } from '../tokens.js'
import { choice, conflict, forbidden, id, list, missing, object, paging, same, sports, text, uid } from './validation.js'

const teamFields = ['name', 'sport', 'location', 'description']
const publicTeam = '-nameKey -revision'

function teamChanges(body, create) {
  const data = object(body, create ? teamFields : teamFields.filter(key => key !== 'sport'))
  if (!Object.keys(data).length) conflict('No changes provided.')
  return {
    ...(create && { sport: choice(data.sport, sports, 'sport') }),
    ...((create || data.name !== undefined) && { name: text(data.name, 'team name', 80), nameKey: text(data.name, 'team name', 80).toLowerCase() }),
    ...(data.location !== undefined && { location: text(data.location, 'location', 100, 0) }),
    ...(data.description !== undefined && { description: text(data.description, 'description', 600, 0) }),
  }
}

export async function teamPermission(models, user, team, session) {
  if (same(team.owner, user._id)) return 'owner'
  if (user.role === 'admin') return 'admin'
  const manager = await models.TeamMembership.exists({ team: team._id, user: user._id, role: 'manager' }).session(session || null)
  return manager ? 'manager' : null
}

function teamRow(team) {
  const value = team.toObject ? team.toObject() : team
  const { nameKey: _name, revision: _revision, __v: _version, ...result } = value
  return result
}

export function createTeamRoutes({ connection, models, authenticate }) {
  const { Team, TeamMembership, TeamInvitation, User } = models
  const router = Router()

  async function transaction(work) {
    try { return await connection.transaction(work) }
    catch (error) {
      if (error.code === 11000) conflict('A matching team, membership, or pending invitation already exists.')
      throw error
    }
  }

  async function edit(req, work, ownerOnly = false) {
    const teamId = id(req.params.teamId)
    return transaction(async session => {
      const team = await Team.findOneAndUpdate({ _id: teamId, active: true }, { $inc: { revision: 1 } }, { session, returnDocument: 'after' })
      if (!team) missing('Team')
      const permission = await teamPermission(models, req.auth.user, team, session)
      if (!permission || (ownerOnly && permission === 'manager')) forbidden()
      return work(team, session)
    })
  }

  async function activeUser(userId, session) {
    if (!await User.exists({ _id: userId, status: 'active' }).session(session)) missing('Active user')
  }

  async function addMember(team, user, session, position) {
    if (await TeamMembership.exists({ team, user }).session(session)) conflict('User is already a member.')
    const [record] = await TeamMembership.create([{ team, user, position }], { session })
    await TeamInvitation.updateMany({ team, user, status: 'pending' }, { status: 'accepted' }, { session })
    return record
  }

  router.get('/', async (req, res) => {
    const params = paging(req.query, ['sport'])
    const filter = { active: true }
    if (req.query.sport !== undefined) filter.sport = choice(req.query.sport, sports, 'sport')
    respond(res, await list(Team, filter, params, undefined, publicTeam))
  })

  router.post('/', authenticate, requireRole('team_manager', 'admin'), async (req, res) => {
    const data = teamChanges(req.body, true)
    const team = await transaction(async session => {
      const [created] = await Team.create([{ ...data, owner: uid(req) }], { session })
      await TeamMembership.create([{ team: created._id, user: uid(req), role: 'manager' }], { session })
      return created
    })
    respond(res, teamRow(team), 201)
  })

  router.get('/mine', authenticate, async (req, res) => {
    const memberships = await TeamMembership.find({ user: uid(req) }, 'team role').lean()
    const result = await list(Team, { active: true, _id: { $in: memberships.map(item => item.team) } },
      paging(req.query), undefined, publicTeam)
    const roles = new Map(memberships.map(item => [String(item.team), item.role]))
    respond(res, { ...result, items: result.items.map(team => ({ ...team, membershipRole: roles.get(String(team._id)) })) })
  })

  router.get('/inbox', authenticate, async (req, res) =>
    respond(res, await list(TeamInvitation, { user: uid(req) }, paging(req.query))))

  router.get('/:teamId', async (req, res) => {
    const team = await Team.findOne({ _id: id(req.params.teamId), active: true }).lean()
    if (!team) missing('Team')
    respond(res, teamRow(team))
  })

  router.patch('/:teamId', authenticate, async (req, res) => {
    const changes = teamChanges(req.body, false)
    const result = await edit(req, async (team, session) => {
      Object.assign(team, changes)
      return team.save({ session })
    })
    respond(res, teamRow(result))
  })

  router.delete('/:teamId', authenticate, async (req, res) => {
    await edit(req, async (team, session) => {
      if (models.TournamentRegistration && await models.TournamentRegistration.exists({
        team: team._id, status: { $in: ['pending', 'approved'] },
      }).session(session)) conflict('Resolve this team’s active registrations before deactivation.')
      team.active = false
      await team.save({ session })
      await TeamInvitation.updateMany({ team: team._id, status: 'pending' }, { status: 'rejected' }, { session })
    }, true)
    res.status(204).end()
  })

  router.get('/:teamId/roster', authenticate, async (req, res) => {
    const team = await Team.findOne({ _id: id(req.params.teamId), active: true }).lean()
    if (!team) missing('Team')
    if (!await teamPermission(models, req.auth.user, team) &&
        !await TeamMembership.exists({ team: team._id, user: uid(req) })) forbidden()
    const result = await list(TeamMembership, { team: team._id }, paging(req.query))
    const users = await User.find({ _id: { $in: result.items.map(item => item.user) } }, 'fullName').lean()
    const names = new Map(users.map(user => [String(user._id), user.fullName]))
    respond(res, { ...result, items: result.items.map(item => ({ ...item, name: names.get(String(item.user)) || 'Unavailable player' })) })
  })

  router.post('/:teamId/members', authenticate, async (req, res) => {
    const data = object(req.body, ['userId', 'position'])
    const user = id(data.userId)
    const position = data.position === undefined ? undefined : text(data.position, 'position', 80, 0)
    respond(res, await edit(req, async (team, session) => {
      await activeUser(user, session)
      return addMember(team._id, user, session, position)
    }), 201)
  })

  router.patch('/:teamId/members/:userId', authenticate, async (req, res) => {
    const role = choice(object(req.body, ['role']).role, ['member', 'manager'], 'team role')
    const user = id(req.params.userId)
    const member = await edit(req, async (team, session) => {
      if (same(team.owner, user)) conflict('The team owner cannot be demoted.')
      const updated = await TeamMembership.findOneAndUpdate({ team: team._id, user }, { role }, { session, returnDocument: 'after' })
      if (!updated) missing('Membership')
      return updated
    }, true)
    respond(res, member)
  })

  router.delete('/:teamId/members/:userId', authenticate, async (req, res) => {
    const user = id(req.params.userId)
    await edit(req, async (team, session) => {
      const membership = await TeamMembership.findOne({ team: team._id, user }).session(session)
      if (!membership) missing('Membership')
      if (same(team.owner, user)) conflict('The team owner cannot be removed.')
      if (membership.role === 'manager' && await teamPermission(models, req.auth.user, team, session) === 'manager') forbidden()
      await membership.deleteOne({ session })
    })
    res.status(204).end()
  })

  router.get('/:teamId/membership', authenticate, async (req, res) => {
    const team = await Team.findOne({ _id: id(req.params.teamId), active: true }).lean()
    if (!team) missing('Team')
    const manager = await teamPermission(models, req.auth.user, team)
    respond(res, await list(TeamInvitation, { team: team._id, ...(!manager && { user: uid(req) }) }, paging(req.query)))
  })

  async function pending(team, user, kind, session) {
    if (await TeamMembership.exists({ team, user }).session(session)) conflict('User is already a member.')
    const [record] = await TeamInvitation.create([{ team, user, kind }], { session })
    return record
  }

  router.post('/:teamId/invitations', authenticate, async (req, res) => {
    const user = id(object(req.body, ['userId']).userId)
    respond(res, await edit(req, async (team, session) => {
      await activeUser(user, session)
      return pending(team._id, user, 'invitation', session)
    }), 201)
  })

  router.post('/:teamId/requests', authenticate, async (req, res) => {
    object(req.body, [])
    const teamId = id(req.params.teamId)
    respond(res, await transaction(async session => {
      const team = await Team.findOneAndUpdate({ _id: teamId, active: true }, { $inc: { revision: 1 } }, { session })
      if (!team) missing('Team')
      return pending(team._id, uid(req), 'request', session)
    }), 201)
  })

  router.post('/:teamId/membership/:itemId/decision', authenticate, async (req, res) => {
    const teamId = id(req.params.teamId), itemId = id(req.params.itemId)
    const status = choice(object(req.body, ['status']).status, ['accepted', 'rejected'], 'decision')
    const record = await transaction(async session => {
      const team = await Team.findOneAndUpdate({ _id: teamId, active: true }, { $inc: { revision: 1 } }, { session })
      if (!team) missing('Team')
      const item = await TeamInvitation.findOne({ _id: itemId, team: teamId }).session(session)
      if (!item) missing('Membership request')
      const allowed = item.kind === 'invitation' ? same(item.user, uid(req)) : await teamPermission(models, req.auth.user, team, session)
      if (!allowed) forbidden()
      if (item.status !== 'pending') conflict('This item has already been decided.')
      if (status === 'accepted') {
        await activeUser(item.user, session)
        await addMember(team._id, item.user, session)
      }
      item.status = status
      return item.save({ session })
    })
    respond(res, record)
  })
  return router
}
