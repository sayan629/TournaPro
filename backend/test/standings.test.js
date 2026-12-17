import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rank, qualificationSides } from '../src/matches/standings.js'

const football = { sport: 'Football', config: { duration: 90, extraTime: false, penalties: false } }
const match = (a, b, goals, status = 'completed') => ({ sides: [a, b], score: { goals }, stage: 'group', status })

test('football ranks confirmed scores by points, difference and goals, retaining zero rows', () => {
  const rows = rank(football, ['a', 'b', 'c', 'd'], [
    match('a','b',[1,1]), match('a','c',[3,0]), match('b','c',[2,0]), match('d','a',[3,0],'live'),
  ], 'A')
  assert.deepEqual(rows.map(row => [row.participant,row.points,row.rank,row.drawn]), [
    ['a',4,1,1], ['b',4,2,1], ['d',0,3,0], ['c',0,4,0],
  ])
  assert.equal(rows.find(row => row.participant === 'd').played, 0)
  assert.ok(rows.every(row => row.qualification === 'pending'))
})

test('finished group seeds only resolved ranks', () => {
  const rows = rank(football, ['a','b'], [match('a','b',[1,1])], 'A')
  assert.ok(rows.every(row => row.rank === 1 && row.qualification === 'unresolved_tie'))
  assert.deepEqual(qualificationSides(['A:1','A:2'], rows), [null,null])
  const resolved = rank(football, ['a','b'], [match('a','b',[2,1])], 'A')
  assert.deepEqual(qualificationSides(['A:1','A:2'], resolved), ['a','b'])
})

test('volleyball accounts for deciding-set losses and cricket preserves unavailable tie breakers', () => {
  const volleyball = { sport: 'Volleyball', config: { bestOf: 3, setPoints: 25, decidingPoints: 15 } }
  const result = rank(volleyball, ['a','b'], [{
    sides: ['a','b'], stage: 'group', status: 'completed', score: { sets: [[25,20],[20,25],[15,11]] },
  }], 'A')
  assert.deepEqual(result.map(row => row.points), [2,1])
  const cricket = { sport: 'Cricket', config: { overs: 20, playingXI: 11 } }
  const row = rank(cricket, ['a','b'], [{
    sides: ['a','b'], stage: 'group', status: 'completed', score: { innings: [
      { side: 0, runs: 100, overs: '20.0', wickets: 3 }, { side: 1, runs: 100, overs: '20.0', wickets: 4 },
    ] },
  }], 'A')[0]
  assert.equal(row.points, 1)
  assert.equal(row.metrics.wicketsTaken, 4)
  assert.equal(Object.hasOwn(row.metrics, 'nrr'), false)
})
