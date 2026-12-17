import { expect, test } from 'vitest'
import { confirmedResult, rankResults, tableRules } from './results'

test('standings use league points then goal difference and count draws', () => {
  const rows = rankResults([
    { sides: ['A', 'B'], totals: [1, 1], winner: null },
    { sides: ['A', 'C'], totals: [3, 0], winner: 0 },
    { sides: ['B', 'C'], totals: [2, 0], winner: 0 },
  ], 'Football')
  expect(rows.map(row => [row.team, row.rank, row.points, row.drawn])).toEqual([['A', 1, 4, 1], ['B', 2, 4, 1], ['C', 3, 0, 0]])
})

test('cricket does not break a points tie using runs without innings data', () => {
  const rows = rankResults([
    { sides: ['A', 'B'], totals: [190, 120], winner: 0 },
    { sides: ['B', 'A'], totals: [140, 138], winner: 0 },
  ], 'Cricket')
  expect(rows.every(row => row.rank === 1 && row.tied)).toBe(true)
  expect(tableRules('Cricket').tie).toMatch(/unavailable/)
})

test('volleyball awards deciding-set points and ignores unconfirmed fixtures', () => {
  const fixture = { slug: 'cup', sides: ['A', 'B'], group: 'A', score: { s10: '25', s11: '20', s20: '20', s21: '25', s30: '15', s31: '9' }, winner: 0 }
  const event = { sport: 'Volleyball', slug: 'cup' }
  expect(confirmedResult(event, { ...fixture, status: 'Live' })).toBeNull()
  const result = confirmedResult(event, { ...fixture, status: 'Completed' })
  expect(rankResults([result], 'Volleyball').map(row => row.points)).toEqual([2, 1])
})
