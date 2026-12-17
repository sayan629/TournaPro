import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cricket, football, badminton, basketball, volleyball, esports } from '../src/matches/scoring.js'
import { matchTransition, nextSides } from '../src/matches/match-routes.js'

test('cricket validates legal balls, allowed wickets, and a successful chase', () => {
  const config = { overs: 20, playingXI: 11 }
  const first = { side: 1, runs: 160, wickets: 6, overs: '20.0' }
  const second = { side: 0, runs: 161, wickets: 4, overs: '18.3' }
  assert.equal(cricket({ innings: [first, second] }, config, true).winner, 0)
  assert.throws(() => cricket({ innings: [first, { ...second, overs: '18.6' }] }, config, true), /balls/)
  assert.throws(() => cricket({ innings: [first, { ...second, runs: 140 }] }, config, true), /Finish/)
})

test('football distinguishes league draws from knockout shootouts', () => {
  const config = { duration: 90, extraTime: true, penalties: true }
  assert.equal(football({ goals: [1, 1] }, config, true, false).winner, null)
  assert.throws(() => football({ goals: [1, 1] }, config, true, true), /requires a winner/)
  assert.equal(football({ goals: [1, 1], penalties: [4, 5] }, config, true, true).winner, 1)
})

test('badminton validates the cap, and volleyball validates a deciding set', () => {
  assert.equal(badminton({ games: [[30, 29], [21, 19]] }, { points: 21, bestOf: 3 }, true).winner, 0)
  assert.throws(() => badminton({ games: [[21, 20], [21, 19]] }, { points: 21, bestOf: 3 }, true), /in progress/)
  const rules = { bestOf: 3, setPoints: 25, decidingPoints: 15 }
  assert.equal(volleyball({ sets: [[25, 21], [21, 25], [13, 15]] }, rules, true).winner, 1)
  assert.throws(() => volleyball({ sets: [[25, 21], [21, 25], [14, 15]] }, rules, true), /in progress/)
})

test('basketball requires a score for every quarter and allows overtime only following a tie', () => {
  const quarters = [[20, 18], [20, 22], [10, 10], [24, 24]]
  assert.throws(() => basketball({ quarters }, { periods: 4 }, true), /Overtime/)
  assert.equal(basketball({ quarters, overtime: [[4, 4], [7, 4]] }, { periods: 4 }, true).winner, 0)
  assert.throws(() => basketball({ quarters: quarters.slice(1) }, { periods: 4 }, true), /quarters/)
})

test('esports requires finished maps and stops entry after clinching the series', () => {
  const map = { name: 'Ascent', rounds: [13, 7], finished: true }
  assert.equal(esports({ maps: [map, { ...map, name: 'Haven' }] }, { bestOf: 3 }, true).winner, 0)
  assert.throws(() => esports({ maps: [map, map, map] }, { bestOf: 3 }, true), /Stop entering/)
  assert.throws(() => esports({ maps: [map, { ...map, finished: false }] }, { bestOf: 3 }, true), /in progress/)
})

test('match state and advancement protect unfinished, cancelled, or occupied slots', () => {
  assert.equal(matchTransition({ status: 'live', stage: 'league' }, 'pause'), 'paused')
  assert.equal(matchTransition({ status: 'paused', stage: 'league' }, 'resume'), 'live')
  assert.throws(() => matchTransition({ status: 'completed' }, 'score'), /not allowed/)
  assert.throws(() => matchTransition({ status: 'scheduled', sides: ['a', null] }, 'start'), /participants/)
  assert.throws(() => matchTransition({ status: 'scheduled', stage: 'knockout' }, 'cancel'), /bracket/)
  assert.deepEqual(nextSides({ status: 'scheduled', sides: ['a', null] }, 1, 'b'), ['a', 'b'])
  assert.throws(() => nextSides({ status: 'scheduled', sides: ['a', 'c'] }, 1, 'b'), /occupied/)
})
