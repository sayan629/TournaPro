import { Router } from 'express'
import { respond } from '../http.js'
import { choice, conflict, forbidden, id, list, missing, object, paging, same, text, uid } from '../competition/validation.js'
import { canManageTournament } from '../competition/tournaments.js'
import { lockEvent, visibleEvent } from './fixtures.js'
import { evaluateScore } from './scoring.js'
import { progressChess } from './chess-progression.js'

export const actions = ['start', 'score', 'pause', 'resume', 'complete', 'cancel']
const transitions = {
  scheduled: { start: 'live', cancel: 'cancelled' },
  live: { score: 'live', pause: 'paused', complete: 'completed', cancel: 'cancelled' },
  paused: { resume: 'live', cancel: 'cancelled' },
}

export function matchTransition(match, action) {
  const status = transitions[match.status]?.[action]
  if (!status) conflict('This match action is not allowed from the current state.')
  if (action === 'cancel' && match.stage === 'knockout') conflict('Knockout cancellation requires a separately resolved bracket outcome.')
  if (action === 'start' && (match.sides.length !== 2 || !match.sides.every(Boolean))) conflict('Both participants must be known first.')
  return status
}

export function nextSides(next, slot, winner) {
  if (!next || next.status !== 'scheduled' || ![0, 1].includes(slot)) conflict('The next bracket slot is unavailable.')
  const sides = [...next.sides]
  if (sides[slot] && !same(sides[slot], winner)) conflict('The next bracket slot is already occupied.')
  sides[slot] = winner
  return sides
}

async function advance(models, match, event, session) {
  if (!match.next) {
    if (event.champion && !same(event.champion, match.winner)) conflict('This tournament already has a champion.')
    event.champion = match.winner
    await event.save({ session })
    return
  }
  const next = await models.Match.findOne({ tournament: event._id, key: match.next }).session(session)
  next.sides = nextSides(next, match.nextSlot, match.winner)
  await next.save({ session })
}

export function createMatchRoutes({ database, models, authenticate, changed = () => {}, notify = async () => [], recalculate = async () => {} }) {
  const router = Router()
  const { Match, MatchAudit } = models
  router.post('/matches/:matchId/actions', authenticate, async (req, res) => {
    const matchId = id(req.params.matchId)
    const data = object(req.body, ['action', 'score', 'reason'])
    const action = choice(data.action, actions, 'match action')
    const reason = data.reason !== undefined || action === 'cancel' ? text(data.reason, 'reason', 400) : undefined
    if (data.score !== undefined && !['score', 'complete'].includes(action)) conflict('Score is only allowed for score and complete actions.')
    let update
    const match = await database.transaction(async session => {
      const document = await Match.findById(matchId).session(session)
      if (!document) missing('Match')
      const event = await lockEvent(models, document.tournament, req.auth.user, session)
      if (event.sport === 'Chess' && action === 'cancel') conflict('Record a forfeit instead of cancelling a chess match.')
      const status = matchTransition(document, action)
      const previousStatus = document.status, before = document.score
      if (action === 'score' || action === 'complete') {
        const source = data.score ?? (action === 'complete' ? document.score : undefined)
        const result = evaluateScore(event, document, source, action === 'complete')
        document.score = result.score
        if (action === 'complete') {
          document.outcome = result.winner === null ? 'draw' : 'win'
          if (result.winner !== null) document.winner = document.sides[result.winner]
        }
      }
      document.status = status
      await document.save({ session })
      await MatchAudit.create([{ match: matchId, actor: uid(req), action, previousStatus, status, before, after: document.score, reason }], { session })
      if (action === 'complete' && document.stage === 'knockout') await advance(models, document, event, session)
      if (action === 'complete' && event.sport === 'Chess') {
        const generated = await progressChess(models, event, session)
        if (generated) await notify({ type: 'fixtures.published', tournament: String(event._id) }, session)
      }
      if (['complete', 'cancel'].includes(action) && (document.stage !== 'knockout' || event.sport === 'Chess')) await recalculate(models, event, session)
      update = { type: 'match.' + action, tournament: String(event._id), match: matchId, status }
      update.recipients = await notify(update, session)
      return document
    })
    await changed(update)
    respond(res, match)
  })

  router.get('/matches/:matchId/audit', authenticate, async (req, res) => {
    const match = await Match.findById(id(req.params.matchId)).lean()
    if (!match) missing('Match')
    const event = await visibleEvent(models, match.tournament, req.auth.user)
    if (!canManageTournament(req.auth.user, event)) forbidden()
    respond(res, await list(MatchAudit, { match: match._id }, paging(req.query)))
  })
  return router
}
