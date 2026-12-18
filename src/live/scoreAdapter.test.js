import { expect, test } from 'vitest'
import { scorePayload, scoreView } from './scoreAdapter'

test('cricket preserves batting order and permits a live first innings from either side', () => {
  const fields = new FormData()
  fields.set('battingFirst', '1')
  fields.set('runs1', '12')
  fields.set('wickets1', '0')
  fields.set('overs1', '1.2')
  const event = { sport: 'Cricket' }
  const score = scorePayload(event, fields)
  expect(score).toEqual({ innings: [{ side: 1, runs: 12, wickets: 0, overs: '1.2' }] })
  expect(scoreView(event, score)).toEqual({ runs1: '12', wickets1: '0', overs1: '1.2' })
})

test('basketball retains multiple overtime periods and rejects gaps', () => {
  const fields = new FormData()
  const event = { sport: 'Basketball', config: { periods: 2 } }
  for (const [key, value] of Object.entries({ p10: 10, p11: 10, p20: 8, p21: 8, o10: 2, o11: 2, o20: 4, o21: 3 })) fields.set(key, String(value))
  const score = scorePayload(event, fields)
  expect(score.overtime).toEqual([[2, 2], [4, 3]])
  expect(scoreView(event, score).o21).toBe('3')
  fields.delete('o10')
  fields.delete('o11')
  expect(() => scorePayload(event, fields)).toThrow('Enter rounds in order.')
})
