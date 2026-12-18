import { Router } from 'express'
import { respond } from '../http.js'
import { conflict, list, optionalAuth, paging, same, id, text } from '../competition/validation.js'
import { entryLabels, visibleEvent } from './fixtures.js'
import { evaluateScore } from './scoring.js'
import { summarizePerformance } from './statistics.js'

const rules = {
  Chess: { unit: 'chess points', tieBreak: 'Points, Buchholz, Sonneborn-Berger, wins, then registration ID. Byes award one point and have no opponent.' },
  Cricket: { unit: 'runs', points: [2, 1, 0], tieBreak: 'Points only. Net run rate is unavailable.' },
  Football: { unit: 'goals', points: [3, 1, 0], difference: true, tieBreak: 'Points, goal difference, then goals for.' },
  Badminton: { unit: 'games', points: [2, 0, 0], difference: true, tieBreak: 'Points, game difference, then games won.' },
  Basketball: { unit: 'points', points: [2, 0, 1], difference: true, tieBreak: 'Points, scoring difference, then points scored.' },
  Volleyball: { unit: 'sets', difference: true, tieBreak: 'Match points, set difference, then sets won.' },
  Esports: { unit: 'maps', points: [3, 0, 0], difference: true, tieBreak: 'Points, map difference, then maps won.' },
}

function rankChess(participants, matches) {
  const rows = new Map(participants.map(participant => [String(participant), {
    participant, group: '', played: 0, won: 0, lost: 0, drawn: 0, points: 0,
    metrics: { unit: 'chess points', for: 0, against: 0, buchholz: 0, sonnebornBerger: 0, winPercentage: 0 },
  }]))
  const encounters = []
  for (const match of matches) {
    if (match.status === 'bye' && match.stage === 'league') {
      const row = rows.get(String(match.sides[0]))
      if (row) row.points++
      continue
    }
    if (match.status !== 'completed') continue
    const result = evaluateScore({ sport: 'Chess' }, match, match.score, true)
    const pair = match.sides.map(side => rows.get(String(side)))
    if (pair.some(row => !row)) continue
    pair.forEach((row, side) => {
      const points = result.metrics[side]
      row.played++
      row[points === 0.5 ? 'drawn' : points === 1 ? 'won' : 'lost']++
      row.points += points
      row.metrics.for += points
      row.metrics.against += result.metrics[1 - side]
      encounters.push({ row, opponent: pair[1 - side], points })
    })
  }
  for (const { row, opponent, points } of encounters) {
    row.metrics.buchholz += opponent.points
    row.metrics.sonnebornBerger += opponent.points * points
  }
  for (const row of rows.values()) row.metrics.winPercentage = row.played ? 100 * row.won / row.played : 0
  return [...rows.values()].sort((a, b) => b.points - a.points || b.metrics.buchholz - a.metrics.buchholz ||
    b.metrics.sonnebornBerger - a.metrics.sonnebornBerger || b.won - a.won ||
    String(a.participant).localeCompare(String(b.participant))).map((row, index) => ({
    ...row, rank: index + 1, qualification: 'not_applicable',
  }))
}

export function rank(event, participants, matches, group = '') {
  if (event.sport === 'Chess') return rankChess(participants, matches)
  const rule = rules[event.sport]
  const rows = new Map(participants.map(participant => [String(participant), {
    participant, group, played: 0, won: 0, lost: 0, drawn: 0, points: 0,
    metrics: { unit: rule.unit, for: 0, against: 0, ...(event.sport === 'Cricket' && { wicketsTaken: 0, wicketsLost: 0 }) },
  }]))
  for (const match of matches.filter(item => item.status === 'completed')) {
    const result = evaluateScore(event, match, match.score, true)
    const deciding = event.sport === 'Volleyball' && result.metrics[0] + result.metrics[1] === event.config.bestOf
    match.sides.forEach((side, index) => {
      const row = rows.get(String(side))
      if (!row) return
      const classification = result.winner === null ? 1 : result.winner === index ? 0 : 2
      row[['won', 'drawn', 'lost'][classification]]++
      row.played++
      row.metrics.for += result.metrics[index]
      row.metrics.against += result.metrics[1 - index]
      if (event.sport === 'Cricket') {
        row.metrics.wicketsLost += result.score.innings.find(innings => innings.side === index).wickets
        row.metrics.wicketsTaken += result.score.innings.find(innings => innings.side !== index).wickets
      }
      row.points += event.sport === 'Volleyball' ?
        (classification === 0 ? (deciding ? 2 : 3) : (deciding ? 1 : 0)) : rule.points[classification]
    })
  }
  for (const row of rows.values()) if (rule.difference) row.metrics.difference = row.metrics.for - row.metrics.against
  const compare = (a, b) => b.points - a.points ||
    (rule.difference ? b.metrics.difference - a.metrics.difference || b.metrics.for - a.metrics.for : 0)
  const sorted = [...rows.values()].sort((a, b) => compare(a, b) || String(a.participant).localeCompare(String(b.participant)))
  const finished = matches.length > 0 && matches.every(match => ['completed', 'cancelled'].includes(match.status))
  return sorted.map((row, index) => {
    const place = sorted.findIndex(other => compare(other, row) === 0) + 1
    const tied = sorted.some((other, i) => i !== index && compare(other, row) === 0)
    return { ...row, rank: place, qualification: !group ? 'not_applicable' : !finished ? 'pending' :
      place > 2 ? 'eliminated' : tied ? 'unresolved_tie' : 'qualified' }
  })
}

export function qualificationSides(slots, rows) {
  return slots.map(slot => {
    const [group, seed] = slot.split(':')
    return rows.find(row => row.group === group && row.rank === Number(seed) && row.qualification === 'qualified')?.participant || null
  })
}

export async function refreshStandings(models, event, session) {
  if (event.format === 'single_elimination' && event.sport !== 'Chess') return
  const tournament = event._id
  const groups = await models.Group.find({ tournament }).session(session).lean()
  const matches = await models.Match.find({ tournament, ...(event.sport !== 'Chess' && { stage: { $in: ['league', 'group'] } }) }).session(session).lean()
  const tables = groups.length ? groups.map(group =>
    rank(event, group.participants, matches.filter(match => match.group === group.key), group.key)) :
    [rank(event, [...new Set(matches.flatMap(match => match.sides.filter(Boolean).map(String)))], matches)]
  const rows = tables.flat()
  await models.Standing.deleteMany({ tournament }, { session })
  if (rows.length) await models.Standing.insertMany(rows.map(row => ({ ...row, tournament })), { session })
  if (!groups.length) return

  const openers = await models.Match.find({ tournament, qualification: { $exists: true } }).session(session)
  for (const match of openers) {
    const sides = qualificationSides(match.qualification, rows)
    // Each group can qualify asynchronously. Resolve its slots immediately.
    if (match.sides.every((side, i) => same(side, sides[i]))) continue
    if (match.status !== 'scheduled' || match.sides.some((side, i) => side && !same(side, sides[i]))) {
      conflict('Group results would overwrite an existing knockout slot.')
    }
    match.sides = sides
    await match.save({ session })
  }
}

export function createStandingsRoutes({ models, authenticate }) {
  const router = Router()
  router.get('/tournaments/:tournamentId/statistics', optionalAuth(authenticate), async (req, res) => {
    const tournament = id(req.params.tournamentId)
    const event = await visibleEvent(models, tournament, req.auth?.user)
    const { page, limit } = paging(req.query)
    const [totalFixtures, performance] = await Promise.all([
      models.Match.countDocuments({ tournament }),
      summarizePerformance(event, models.Match.find({ tournament, status: 'completed' }).select('sides score stage status').lean().cursor()),
    ])
    const items = performance.items.slice((page - 1) * limit, page * limit)
    const entries = await entryLabels(models, tournament, items.map(row => row.participant))
    respond(res, { items, entries, page, limit, total: performance.items.length, totalFixtures,
      completed: performance.completed, sport: event.sport, scope: event.entryType })
  })
  router.get('/tournaments/:tournamentId/standings', optionalAuth(authenticate), async (req, res) => {
    const tournament = id(req.params.tournamentId)
    const event = await visibleEvent(models, tournament, req.auth?.user)
    const params = paging(req.query, ['group'])
    const filter = { tournament, ...(req.query.group !== undefined && { group: text(req.query.group, 'group', 8) }) }
    const result = await list(models.Standing, filter, params, { group: 1, rank: 1, participant: 1 }, '-__v')
    const entries = await entryLabels(models, tournament, result.items.map(row => row.participant))
    respond(res, { ...result, entries, sport: event.sport, champion: event.champion || null, tieBreak: rules[event.sport].tieBreak })
  })
  router.get('/tournaments/:tournamentId/groups', optionalAuth(authenticate), async (req, res) => {
    const tournament = id(req.params.tournamentId)
    await visibleEvent(models, tournament, req.auth?.user)
    respond(res, await list(models.Group, { tournament }, paging(req.query), { key: 1 }, '-__v'))
  })
  router.get('/tournaments/:tournamentId/bracket', optionalAuth(authenticate), async (req, res) => {
    const tournament = id(req.params.tournamentId)
    const event = await visibleEvent(models, tournament, req.auth?.user)
    const result = await list(models.Match, { tournament, stage: 'knockout' }, paging(req.query), { round: 1, ordinal: 1 }, '-__v')
    const entries = [...new Set(result.items.flatMap(match => match.sides.filter(Boolean).map(String)))]
    respond(res, { ...result, entries: await entryLabels(models, tournament, entries), champion: event.champion || null })
  })
  return router
}
