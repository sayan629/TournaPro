import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tournamentFields } from '../src/competition/tournament-rules.js'
import { registrationInput } from '../src/competition/registrations.js'
import { generatePlan } from '../src/matches/fixture-plan.js'
import { balanceColors, swissRound, swapChessPairings } from '../src/matches/chess-pairing.js'
import { evaluateScore } from '../src/matches/scoring.js'
import { rank } from '../src/matches/standings.js'
import { progressChess } from '../src/matches/chess-progression.js'

const event = { sport: 'Chess', format: 'swiss', config: { minutes: 30, rounds: 2 } }
const completed = (sides, result, extra = {}) => ({ sides, stage: 'league', status: 'completed', score: { result, ...extra } })
test('chess registration accepts only the authenticated individual', () => {
  const individual = { sport: 'Chess', entryType: 'individual' }
  assert.deepEqual(registrationInput(individual, {}, 'player'), { participantUsers: ['player'] })
  assert.throws(() => registrationInput(individual, { teamId: 'a'.repeat(24) }, 'player'))
  assert.throws(() => registrationInput(individual, { partnerId: 'b'.repeat(24) }, 'player'))
})
test('chess requires individual entry and restricts formats and rounds', () => {
  const input = { ...event, name: 'Chess Open', slug: 'chess-open', description: 'Open', visibility: 'public',
    entryType: 'individual', capacity: 8, opens: '2027-01-01T00:00:00Z', closes: '2027-01-02T00:00:00Z',
    start: '2027-01-03T00:00:00Z', end: '2027-01-04T00:00:00Z', location: 'Pune', venue: 'Hall', timezone: 'UTC' }
  assert.equal(tournamentFields(input).entryType, 'individual')
  assert.throws(() => tournamentFields({ ...input, entryType: 'team' }))
  assert.throws(() => tournamentFields({ ...input, format: 'groups_then_knockout' }))
  assert.throws(() => tournamentFields({ ...input, capacity: 2 }))
  assert.throws(() => tournamentFields({ ...input, sport: 'Football', entryType: 'team' }))
})
test('chess results distinguish draws, forfeits and knockout tiebreaks', () => {
  const score = (value, stage = 'league') => evaluateScore(event, { stage }, value, true)
  assert.deepEqual(score({ result: 'draw' }).metrics, [0.5, 0.5])
  assert.equal(score({ result: 'forfeit', forfeitSide: 'white' }).winner, 1)
  assert.throws(() => score({ result: 'forfeit' }))
  assert.throws(() => score({ result: 'draw' }, 'knockout'))
  assert.deepEqual(score({ result: 'draw', tiebreakWinner: 'black' }, 'knockout').metrics, [0.5, 0.5])
  assert.equal(score({ result: 'draw', tiebreakWinner: 'black' }, 'knockout').winner, 1)
})
test('round robin and elimination use distinct entries and Swiss avoids repeats and balances byes', () => {
  const players = ['a','b','c','d','e']
  const rr = balanceColors(generatePlan('round_robin', players).matches)
  assert.equal(rr.length, 10)
  assert.equal(new Set(rr.map(m => [...m.sides].sort().join(':'))).size, 10)
  assert.ok(generatePlan('single_elimination', players).matches.some(m => m.status === 'bye'))
  assert.throws(() => generatePlan('round_robin', ['a','a']))
  let previous = []
  for (let round = 1; round <= 4; round++) {
    const next = swissRound(players.map(participant => ({ participant })), previous, round)
    assert.equal(next.filter(m => m.status === 'bye').length, 1)
    previous.push(...next)
  }
  assert.equal(new Set(previous.filter(m => m.status === 'bye').map(m => m.winner)).size, 4)
  assert.equal(new Set(previous.filter(m => m.status !== 'bye').map(m => [...m.sides].sort().join(':'))).size, 8)
})
test('standings calculate Buchholz and Sonneborn-Berger from opponents, excluding bye opponents', () => {
  const rows = rank(event, ['a','b','c'], [completed(['a','b'], 'white'), completed(['b','c'], 'draw'),
    { sides: ['c',null], stage: 'league', status: 'bye' }])
  const a = rows.find(row => row.participant === 'a'), b = rows.find(row => row.participant === 'b')
  assert.equal(a.points, 1)
  assert.equal(a.metrics.buchholz, 0.5)
  assert.equal(a.metrics.sonnebornBerger, 0.5)
  assert.equal(b.metrics.buchholz, 2.5)
  assert.equal(b.metrics.sonnebornBerger, 0.75)
  assert.equal(rows.find(row => row.participant === 'c').points, 1.5)
})
test('manual pairing swaps preserve unique players and reject repeats and scheduled matches', () => {
  const first = { key: 'a', round: 2, status: 'scheduled', sides: ['a','b'] }
  const second = { key: 'b', round: 2, status: 'scheduled', sides: ['c','d'] }
  assert.deepEqual(swapChessPairings(first, second, 0, 1, []), [['d','b'],['c','a']])
  assert.throws(() => swapChessPairings(first, second, 0, 1, [{ sides: ['d','b'] }]))
  assert.throws(() => swapChessPairings(first, { ...second, scheduledAt: new Date() }, 0, 1, []))
})
test('Swiss progression creates one next round and sets champion after the final round', async () => {
  const matches = [completed(['a','b'], 'white'), completed(['c','d'], 'white')]
  matches.forEach(match => { match.round = 1 })
  const tournament = { ...event, _id: 'event', async save() {} }
  const models = { Match: { find: () => ({ session: () => ({ lean: async () => matches }) }),
    async insertMany(rows) { matches.push(...rows) } } }
  assert.equal(await progressChess(models, tournament, {}), true)
  assert.equal(matches.length, 4)
  assert.equal(await progressChess(models, tournament, {}), false)
  for (const match of matches.slice(2)) { match.status = 'completed'; match.score = { result: 'white' } }
  assert.equal(await progressChess(models, tournament, {}), false)
  assert.ok(tournament.champion)
})
