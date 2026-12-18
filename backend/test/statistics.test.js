import assert from 'node:assert/strict'
import { test } from 'node:test'
import { summarizePerformance } from '../src/matches/statistics.js'

test('completed performance uses the correct metrics for all six sports', async () => {
  const cases = [
    ['Cricket', { overs: 1, playingXI: 2 }, { innings: [{ side: 0, runs: 6, wickets: 0, overs: '1.0' }, { side: 1, runs: 7, wickets: 0, overs: '0.5' }] }, 'runs', 6],
    ['Football', { duration: 90 }, { goals: [2, 1] }, 'goals', 2],
    ['Badminton', { bestOf: 3, points: 21 }, { games: [[21, 10], [21, 14]] }, 'games', 2],
    ['Basketball', { periods: 4 }, { quarters: [[20, 10], [20, 10], [20, 10], [20, 10]] }, 'points', 80],
    ['Volleyball', { bestOf: 3, setPoints: 25, decidingPoints: 15 }, { sets: [[25, 10], [25, 12]] }, 'sets', 2],
    ['Esports', { bestOf: 1 }, { maps: [{ name: 'Arena', rounds: [13, 5], finished: true }] }, 'maps', 1],
  ]
  for (const [sport, config, score, unit, scored] of cases) {
    const result = await summarizePerformance({ sport, config }, [
      { status: 'completed', stage: 'league', sides: ['a', 'b'], score },
      { status: 'live', stage: 'league', sides: ['a', 'b'] },
    ])
    assert.equal(result.completed, 1)
    assert.equal(result.items.length, 2)
    const a = result.items.find(item => item.participant === 'a')
    assert.equal(a.metrics.unit, unit)
    assert.equal(a.metrics.for, scored)
    assert.equal(a.played, 1)
    assert.equal(a.won + a.lost, 1)
    if (['Badminton', 'Volleyball', 'Esports'].includes(sport)) assert.ok(a.metrics.pointsFor > 0)
  }
})
