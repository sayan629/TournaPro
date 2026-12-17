import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generatePlan } from '../src/matches/fixture-plan.js'

test('single elimination distributes byes and slots exactly once', () => {
  const plan = generatePlan('single_elimination', ['a', 'b', 'c', 'd', 'e']);
  assert.equal(plan.matches.length, 7)
  assert.equal(plan.matches.filter(match => match.status === 'bye').length, 3)
  assert.equal(plan.matches.filter(match => match.round === 2).flatMap(match => match.sides).filter(Boolean).length, 3)
  assert.deepEqual(plan, generatePlan('single_elimination', ['a', 'b', 'c', 'd', 'e']))
})

test('round-robin schedules every pair once for odd and even counts', () => {
  for (const size of [5, 6]) {
    const entries = Array.from({ length: size }, (_, i) => String(i))
    const { matches } = generatePlan('round_robin', entries)
    assert.equal(matches.length, size * (size - 1) / 2)
    assert.equal(new Set(matches.map(match => [...match.sides].sort().join(':'))).size, matches.length)
    for (const entry of entries) assert.equal(matches.filter(match => match.sides.includes(entry)).length, size - 1)
  }
})

test('groups seed empty knockout slots and reject duplicate participants', () => {
  const { groups, matches } = generatePlan('groups_then_knockout', ['a','b','c','d','e','f','g','h'])
  assert.equal(groups.length, 4)
  assert.equal(matches.filter(match => match.stage === 'group').length, 4)
  const open = matches.filter(match => match.qualification)
  assert.equal(new Set(open.flatMap(match => match.qualification)).size, 8)
  assert.ok(open.every(match => match.sides.every(side => side === null)))
  assert.throws(() => generatePlan('round_robin', ['a', 'a']), /distinct/)
})
