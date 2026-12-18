import { Router } from 'express'
import { respond } from '../http.js'
import { choice, conflict, forbidden, id, list, missing, number, object, optionalAuth, paging, same, text, uid } from '../competition/validation.js'
import { canManageTournament, isPublicTournament } from '../competition/tournaments.js'
import { isoTime } from '../competition/tournament-rules.js'
import { generatePlan } from './fixture-plan.js'
import { hasCodeAccess } from '../competition/access-codes.js'
import { balanceColors, swapChessPairings, swissRound } from './chess-pairing.js'

export async function visibleEvent(models, tournament, user) {
  const event = await models.Tournament.findById(tournament).lean()
  if (!event || (!isPublicTournament(event) && !canManageTournament(user, event) && !await hasCodeAccess(models, event, user))) missing('Tournament')
  return event
}

export async function entryLabels(models, tournament, entries) {
  if (!entries.length) return []
  const filter = { tournament, status: 'approved', _id: { $in: entries } }
  const rows = await models.TournamentRegistration.find(filter, 'entryType team participantUsers')
    .populate('team', 'name').populate('participantUsers', 'fullName').lean()
  return rows.map(row => ({
    id: row._id,
    ...(row.team && { teamId: row.team._id }),
    ...(row.participantUsers?.length && { players: row.participantUsers.map(user => ({ id: user._id, label: user.fullName })) }),
    label: row.team?.name || row.participantUsers.map(user => user.fullName).join(' / '),
  }))
}

export async function lockEvent(models, tournament, user, session) {
  const event = await models.Tournament.findOneAndUpdate({ _id: tournament }, { $inc: { fixtureRevision: 1 } },
    { session, returnDocument: 'after' })
  if (!event) missing('Tournament')
  if (user.role !== 'organizer' || !same(event.owner, user._id)) forbidden()
  if (!['registration_closed', 'ongoing'].includes(event.status)) conflict('Close registration before managing fixtures.')
  return event
}

export function createFixtureRoutes({ database, models, authenticate, changed = () => {}, notify = async () => [], recalculate = async () => {} }) {
  const router = Router()
  const { TournamentRegistration, Match, Group, MatchAudit } = models

  router.post('/tournaments/:tournamentId/fixtures/generate', authenticate, async (req, res) => {
    object(req.body, [])
    const tournament = id(req.params.tournamentId)
    let result, recipients
    const update = { type: 'fixtures.published', tournament }
    try {
      result = await database.transaction(async session => {
        const event = await lockEvent(models, tournament, req.auth.user, session)
        if (event.fixturesGeneratedAt) conflict('Fixtures have already been generated.')
        if (await TournamentRegistration.exists({ tournament, status: 'pending' }).session(session)) conflict('Resolve pending registrations first.')
        const accepted = await TournamentRegistration.find({ tournament, status: 'approved' }, '_id entryType participantUsers')
          .sort({ createdAt: 1, _id: 1 }).limit(65).session(session).lean()
        if (event.sport === 'Chess' && (accepted.some(item => item.entryType !== 'individual' || item.participantUsers.length !== 1) ||
          new Set(accepted.map(item => String(item.participantUsers[0]))).size !== accepted.length)) conflict('Chess requires distinct individual players.')
        if (event.format === 'swiss' && (accepted.length < 2 || accepted.length > 64 || event.config.rounds >= accepted.length))
          conflict('Swiss rounds must be fewer than the number of approved players (maximum 64).')
        const entries = accepted.map(item => item._id)
        const plan = event.format === 'swiss'
          ? { groups: [], matches: swissRound(entries.map(participant => ({ participant })), [], 1) }
          : generatePlan(event.format, entries)
        if (event.sport === 'Chess' && event.format === 'round_robin') balanceColors(plan.matches)
        if (plan.groups.length) await Group.insertMany(plan.groups.map(item => ({ tournament, ...item })), { session })
        await Match.insertMany(plan.matches.map(item => ({ tournament, ...item })), { session })
        event.fixturesGeneratedAt = new Date()
        await event.save({ session })
        await recalculate(models, event, session)
        recipients = await notify(update, session)
        return { fixtures: plan.matches.length, groups: plan.groups.length }
      })
    } catch (error) {
      if (error.code === 11000) conflict('Fixtures have already been generated.')
      throw error
    }
    await changed({ ...update, recipients })
    respond(res, result, 201)
  })

  router.get('/tournaments/:tournamentId/fixtures', optionalAuth(authenticate), async (req, res) => {
    const tournament = id(req.params.tournamentId)
    await visibleEvent(models, tournament, req.auth?.user)
    const params = paging(req.query, ['stage', 'group', 'status', 'round', 'date'])
    const filter = { tournament }
    if (req.query.stage !== undefined) filter.stage = choice(req.query.stage, ['league', 'group', 'knockout'], 'stage')
    if (req.query.group !== undefined) filter.group = text(req.query.group, 'group', 8)
    if (req.query.status !== undefined) filter.status = choice(req.query.status, ['scheduled', 'live', 'paused', 'completed', 'cancelled', 'bye'], 'status')
    if (req.query.round !== undefined) {
      const value = typeof req.query.round === 'string' && /^\d+$/.test(req.query.round) ? Number(req.query.round) : NaN
      filter.round = number(value, 1, 256, 'round')
    }
    if (req.query.date !== undefined) {
      const date = isoTime(req.query.date, 'fixture date')
      filter.scheduledAt = { $gte: date, $lt: new Date(date.valueOf() + 86400000) }
    }
    const result = await list(Match, filter, params, { stage: 1, round: 1, ordinal: 1, _id: 1 }, '-__v')
    const entries = [...new Set(result.items.flatMap(match => match.sides.filter(Boolean).map(String)))]
    respond(res, { ...result, entries: await entryLabels(models, tournament, entries) })
  })

  router.get('/tournaments/:tournamentId/participant-labels', optionalAuth(authenticate), async (req, res) => {
    const tournament = id(req.params.tournamentId)
    await visibleEvent(models, tournament, req.auth?.user)
    const params = paging(req.query)
    const result = await list(TournamentRegistration, { tournament, status: 'approved' }, params, undefined, '_id')
    respond(res, { page: result.page, limit: result.limit, total: result.total,
      items: await entryLabels(models, tournament, result.items.map(item => item._id)) })
  })

  router.get('/matches/:matchId', optionalAuth(authenticate), async (req, res) => {
    const match = await Match.findById(id(req.params.matchId)).select('-__v').lean()
    if (!match) missing('Match')
    await visibleEvent(models, match.tournament, req.auth?.user)
    respond(res, { ...match, entries: await entryLabels(models, match.tournament, match.sides.filter(Boolean)) })
  })

  router.patch('/matches/:matchId/schedule', authenticate, async (req, res) => {
    const matchId = id(req.params.matchId)
    const body = object(req.body, ['scheduledAt', 'venue', 'reason'])
    const scheduledAt = isoTime(body.scheduledAt, 'match time')
    const venue = text(body.venue, 'venue', 150)
    const reason = body.reason === undefined ? undefined : text(body.reason, 'reason', 400)
    let update
    const match = await database.transaction(async session => {
      const snapshot = await Match.findById(matchId).session(session)
      if (!snapshot) missing('Match')
      const event = await lockEvent(models, snapshot.tournament, req.auth.user, session)
      if (snapshot.status !== 'scheduled') conflict('Only scheduled fixtures can be rescheduled.')
      if (scheduledAt < event.start || scheduledAt > event.end) conflict('The time must be within the tournament dates.')
      if (snapshot.scheduledAt && !reason) conflict('Enter a reason for rescheduling.')
      if (await Match.exists({ tournament: event._id, _id: { $ne: matchId }, scheduledAt,
        status: { $in: ['scheduled', 'live', 'paused'] },
        $or: [{ venue }, { sides: { $in: snapshot.sides.filter(Boolean) } }],
      }).session(session)) conflict('Venue or participant already scheduled at that time.')
      const before = { scheduledAt: snapshot.scheduledAt, venue: snapshot.venue }
      Object.assign(snapshot, { scheduledAt, venue, scheduleReason: reason })
      await snapshot.save({ session })
      await MatchAudit.create([{ match: matchId, actor: uid(req), action: before.scheduledAt ? 'rescheduled' : 'scheduled',
        before, after: { scheduledAt, venue }, reason }], { session })
      update = { type: before.scheduledAt ? 'fixture.rescheduled' : 'fixture.scheduled', tournament: String(event._id), match: matchId }
      update.recipients = await notify(update, session)
      return snapshot
    })
    await changed(update)
    respond(res, match)
  })

  router.patch('/matches/:matchId/chess-colours', authenticate, async (req, res) => {
    object(req.body, [])
    const matchId = id(req.params.matchId)
    let update
    const match = await database.transaction(async session => {
      const document = await Match.findById(matchId).session(session)
      if (!document) missing('Match')
      const event = await lockEvent(models, document.tournament, req.auth.user, session)
      if (event.sport !== 'Chess' || document.status !== 'scheduled' || !document.sides.every(Boolean) ||
          document.sides.length !== 2 || same(document.sides[0], document.sides[1]))
        conflict('Only an unstarted chess match with two distinct players can swap colours.')
      const before = [...document.sides]
      document.sides = [...before].reverse()
      await document.save({ session })
      await MatchAudit.create([{ match: matchId, actor: uid(req), action: 'colours_swapped', before, after: document.sides }], { session })
      update = { type: 'fixture.rescheduled', tournament: String(event._id), match: matchId }
      update.recipients = await notify(update, session)
      return document
    })
    await changed(update)
    respond(res, match)
  })

  router.patch('/matches/:matchId/chess-pairing', authenticate, async (req, res) => {
    const body = object(req.body, ['otherMatchId', 'side', 'otherSide'])
    const matchId = id(req.params.matchId), otherId = id(body.otherMatchId)
    let update
    const result = await database.transaction(async session => {
      const first = await Match.findById(matchId).session(session)
      if (!first) missing('Match')
      const event = await lockEvent(models, first.tournament, req.auth.user, session)
      if (event.sport !== 'Chess' || event.format === 'round_robin' ||
          (event.format === 'single_elimination' && first.round !== 1)) conflict('Pairing changes are available for Swiss rounds and the opening knockout round.')
      const second = await Match.findOne({ _id: otherId, tournament: event._id }).session(session)
      if (!second) missing('Match')
      const previous = event.format === 'swiss' ?
        await Match.find({ tournament: event._id, round: { $lt: first.round } }).session(session).lean() : []
      const sides = swapChessPairings(first, second, body.side, body.otherSide, previous)
      const before = [[...first.sides], [...second.sides]]
      first.sides = sides[0]; second.sides = sides[1]
      await first.save({ session }); await second.save({ session })
      await MatchAudit.create([first, second].map((match, index) => ({
        match: match._id, actor: uid(req), action: 'pairing_changed', before: before[index], after: sides[index],
      })), { session })
      update = { type: 'fixtures.published', tournament: String(event._id) }
      update.recipients = await notify(update, session)
      return first
    })
    await changed(update)
    respond(res, result)
  })
  return router
}
