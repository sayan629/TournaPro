import { Router } from 'express'
import { respond } from '../http.js'
import { canManageTournament } from './tournaments.js'
import { hasCodeAccess } from './access-codes.js'
import { teamPermission } from './teams.js'
import { registrationStates } from './registration-model.js'
import { choice, conflict, forbidden, id, invalid, list, missing, object, paging, same, text, uid } from './validation.js'

export function registrationOpen(event, now) {
  return ['upcoming', 'registration_open'].includes(event.status) && now >= event.opens && now < event.closes
}

export function registrationInput(event, data, applicant) {
  if (event.entryType === 'team') {
    if (data.partnerId !== undefined) invalid('A team entry cannot include a partner.')
    return { team: id(data.teamId) }
  }
  if (data.teamId !== undefined) invalid('Only team entries accept teamId.')
  if (event.entryType === 'individual') {
    if (data.partnerId !== undefined) invalid('An individual entry cannot include a partner.')
    return { participantUsers: [applicant] }
  }
  const partner = id(data.partnerId)
  if (same(partner, applicant)) invalid('Choose a different account as your partner.')
  return { participantUsers: [applicant, partner] }
}

const viewerFilter = user => ({ $or: [{ applicant: user }, { participantUsers: user }] })
function view(record) {
  const { active: _active, __v: _version, ...result } = record.toObject ? record.toObject() : record
  return result
}

export function createRegistrationRoutes({ connection, models, authenticate, notify = async () => [], changed = () => {}, clock = () => new Date() }) {
  const { Team, TeamMembership, Tournament, TournamentRegistration: Registration, User } = models
  const router = Router()

  async function transaction(work) {
    try { return await connection.transaction(work) }
    catch (error) {
      if (error.code === 11000) conflict('This team or participant already has an active entry in the tournament.')
      throw error
    }
  }

  async function registrationNotice(record, session) {
    const update = { type: 'registration.changed', tournament: String(record.tournament),
      registration: String(record._id), status: record.status }
    return { ...update, recipients: await notify(update, session) }
  }

  async function tournament(tournamentId, session) {
    const event = await Tournament.findById(tournamentId).session(session || null)
    if (!event) missing('Tournament')
    return event
  }

  async function reserve(event, now, session) {
    const changed = await Tournament.updateOne({
      _id: event._id, visibility: event.visibility, status: { $in: ['upcoming', 'registration_open'] },
      opens: { $lte: now }, closes: { $gt: now }, $expr: { $lt: ['$occupied', '$capacity'] },
    }, { $inc: { occupied: 1 } }, { session })
    if (!changed.modifiedCount) conflict('Tournament capacity has been reached or registration is closed.')
  }

  async function roster(teamId, event, session, user) {
    // Serialize against concurrent roster changes and team deactivation.
    const team = await Team.findOneAndUpdate({ _id: teamId, active: true, sport: event.sport },
      { $inc: { revision: 1 } }, { session, returnDocument: 'after' })
    if (!team) conflict('The team is inactive or is not eligible for this sport.')
    if (user && !await teamPermission(models, user, team, session)) forbidden()
    const members = await TeamMembership.find({ team: teamId }, 'user').limit(event.maxRoster + 1).session(session).lean()
    if (members.length < event.minRoster || members.length > event.maxRoster) conflict('The roster does not meet tournament size limits.')
    const users = members.map(member => member.user)
    await activeAccounts(users, session)
    return users
  }

  async function activeAccounts(users, session) {
    if (users.length !== await User.countDocuments({ _id: { $in: users }, status: 'active' }).session(session)) {
      conflict('Every participant must have an active account.')
    }
  }

  router.post('/tournaments/:tournamentId/registrations', authenticate, async (req, res) => {
    const tournamentId = id(req.params.tournamentId)
    const data = object(req.body, ['teamId', 'partnerId', 'note'])
    const note = data.note === undefined ? undefined : text(data.note, 'registration note', 600, 0)
    const applicant = uid(req)
    let update
    const created = await transaction(async session => {
      const event = await tournament(tournamentId, session)
      if (event.visibility !== 'public') {
        // Serialize redemption-based registration with code revocation.
        const lock = await models.TournamentCode?.updateOne({ _id: event._id, status: 'active' }, { $inc: { revision: 1 } }, { session })
        if (!lock?.matchedCount || !await hasCodeAccess(models, event, req.auth.user, session)) missing('Tournament')
      }
      const now = clock()
      if (!registrationOpen(event, now)) conflict('Tournament registration is not open.')
      const entry = registrationInput(event, data, applicant)
      await reserve(event, now, session)
      if (entry.team) entry.roster = await roster(entry.team, event, session, req.auth.user)
      else await activeAccounts(entry.participantUsers, session)
      const [record] = await Registration.create([{
        ...entry, entryType: event.entryType, tournament: event._id, applicant, note,
      }], { session })
      update = await registrationNotice(record, session)
      return record
    })
    await changed(update)
    respond(res, view(created), 201)
  })

  async function summaries(result) {
    const records = result.items
    const teamIds = [...new Set(records.filter(item => item.team).map(item => String(item.team)))]
    const tournamentIds = [...new Set(records.map(item => String(item.tournament)))]
    const userIds = [...new Set(records.flatMap(item => [item.applicant, ...(item.participantUsers || []), ...(item.roster || [])]).filter(Boolean).map(String))]
    const [teams, tournaments, people] = await Promise.all([
      teamIds.length ? Team.find({ _id: { $in: teamIds } }, 'name').lean() : [],
      tournamentIds.length ? Tournament.find({ _id: { $in: tournamentIds } }, 'name').lean() : [],
      userIds.length ? User.find({ _id: { $in: userIds } }, 'fullName').lean() : [],
    ])
    const names = new Map(people.map(person => [String(person._id), person.fullName]))
    const teamNames = new Map(teams.map(team => [String(team._id), team.name]))
    const tournamentNames = new Map(tournaments.map(event => [String(event._id), event.name]))
    return { ...result, items: records.map(item => ({
      ...item, tournamentName: tournamentNames.get(String(item.tournament)) || 'Tournament unavailable',
      entryLabel: item.team ? teamNames.get(String(item.team)) || 'Team unavailable' :
        (item.participantUsers || []).map(user => names.get(String(user)) || 'Player unavailable').join(' / '),
      participantNames: (item.team ? item.roster || [] : item.participantUsers || []).map(user => names.get(String(user)) || 'Player unavailable'),
    })) }
  }

  router.get('/registrations/me', authenticate, async (req, res) => {
    respond(res, await summaries(await list(Registration, viewerFilter(uid(req)), paging(req.query), undefined, '-__v')))
  })

  router.get('/registrations/:registrationId', authenticate, async (req, res) => {
    const item = await Registration.findById(id(req.params.registrationId)).lean()
    if (!item) missing('Registration')
    const event = await tournament(item.tournament)
    if (!canManageTournament(req.auth.user, event) && !same(item.applicant, uid(req)) &&
        !item.participantUsers.some(user => same(user, uid(req)))) missing('Registration')
    respond(res, view(item))
  })

  async function ownerList(req, res, approved) {
    const event = await tournament(id(req.params.tournamentId))
    if (!canManageTournament(req.auth.user, event)) forbidden()
    const filter = { tournament: event._id }
    const pager = paging(req.query, approved ? [] : ['status'])
    if (approved) filter.status = 'approved'
    else if (req.query.status !== undefined) filter.status = choice(req.query.status, registrationStates, 'status')
    respond(res, await summaries(await list(Registration, filter, pager, undefined, '-__v')))
  }
  router.get('/tournaments/:tournamentId/registrations', authenticate, (req, res) => ownerList(req, res, false))
  router.get('/tournaments/:tournamentId/participants', authenticate, (req, res) => ownerList(req, res, true))

  router.patch('/registrations/:registrationId/decision', authenticate, async (req, res) => {
    const registrationId = id(req.params.registrationId)
    const data = object(req.body, ['status', 'reason'])
    const status = choice(data.status, ['approved', 'rejected'], 'decision')
    const reason = status === 'rejected' || data.reason !== undefined ? text(data.reason, 'review reason', 600) : undefined
    let update
    const updated = await transaction(async session => {
      const item = await Registration.findById(registrationId).session(session)
      if (!item) missing('Registration')
      const event = await tournament(item.tournament, session)
      if (req.auth.user.role !== 'organizer' || !same(event.owner, uid(req))) forbidden()
      if (item.status !== 'pending') conflict('Only pending entries can be reviewed.')
      const lock = await Tournament.updateOne({
        _id: event._id, status: { $in: ['upcoming', 'registration_open', 'registration_closed'] }, start: { $gt: clock() },
      }, status === 'rejected' ? { $inc: { occupied: -1 } } : { $currentDate: { updatedAt: true } }, { session })
      if (!lock.matchedCount) conflict('Registration review is closed.')
      if (status === 'approved') {
        if (item.team) item.roster = await roster(item.team, event, session)
        else await activeAccounts(item.participantUsers, session)
      }
      item.status = status
      item.active = status === 'approved'
      item.reason = reason
      item.reviewedBy = uid(req)
      item.reviewedAt = clock()
      await item.save({ session })
      update = await registrationNotice(item, session)
      return item
    })
    await changed(update)
    respond(res, view(updated))
  })

  router.post('/registrations/:registrationId/withdraw', authenticate, async (req, res) => {
    object(req.body, [])
    const registrationId = id(req.params.registrationId)
    let update
    const updated = await transaction(async session => {
      const item = await Registration.findById(registrationId).session(session)
      if (!item) missing('Registration')
      if (!same(item.applicant, uid(req))) forbidden()
      if (!['pending', 'approved'].includes(item.status)) conflict('This entry cannot be withdrawn.')
      const event = await tournament(item.tournament, session)
      const now = clock()
      if (!(now < event.closes) || !['upcoming', 'registration_open', 'registration_closed'].includes(event.status)) conflict('The withdrawal window is closed.')
      const released = await Tournament.updateOne({ _id: event._id, status: event.status, occupied: { $gt: 0 }, fixturesGeneratedAt: { $exists: false } },
        { $inc: { occupied: -1 } }, { session })
      if (!released.modifiedCount) conflict('Tournament state changed. Refresh before retrying.')
      item.active = false
      item.status = 'withdrawn'
      item.withdrawnAt = now
      await item.save({ session })
      update = await registrationNotice(item, session)
      return item
    })
    await changed(update)
    respond(res, view(updated))
  })
  return router
}
