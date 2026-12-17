import { expect, test } from 'vitest'
import { evaluateScore } from './scoring'

const complete = (sport, score, options = {}, round = 'Group stage') =>
  evaluateScore(score, { sport, ...options }, { round }, true)

test('cricket validates cricket overs, innings completion and successful chases', () => {
  const score = { runs0: '157', wickets0: '4', overs0: '20.0', runs1: '158', wickets1: '5', overs1: '19.2' }
  expect(complete('Cricket', score).winner).toBe(1)
  expect(complete('Cricket', { ...score, overs1: '19.6' }).error).toMatch(/overs/)
  expect(complete('Cricket', { ...score, runs1: '156' }).error).toMatch(/innings/)
})

test('football handles league draws and validates shootouts for tied knockout matches', () => {
  expect(complete('Football', { goals0: '1', goals1: '1' }).winner).toBeNull()
  expect(complete('Football', { goals0: '1', goals1: '1' }, {}, 'Final').error).toMatch(/shootout/)
  expect(complete('Football', { goals0: '1', goals1: '1', pk0: '4', pk1: '5' }, {}, 'Final').winner).toBe(1)
})

test('badminton win-by-two and final point cap are checked', () => {
  expect(complete('Badminton', { g10: '21', g11: '20', g20: '21', g21: '18' }).error).toBeTruthy()
  expect(complete('Badminton', { g10: '30', g11: '29', g20: '21', g21: '18' }).winner).toBe(0)
})

test('basketball requires full regulation periods and applies overtime only after a tie', () => {
  const regulation = { p10: '16', p11: '18', p20: '21', p21: '19' }
  const settings = { config: { periods: '2' } }
  expect(complete('Basketball', regulation, settings).error).toMatch(/overtime/)
  expect(complete('Basketball', { ...regulation, o10: '5', o11: '8' }, settings).winner).toBe(1)
  expect(complete('Basketball', { ...regulation, p10: '20', o10: '5', o11: '8' }, settings).error).toMatch(/tied regulation/)
})

test('volleyball deciding set and esports map names determine valid results', () => {
  const score = { s10: '25', s11: '21', s20: '21', s21: '25', s30: '15', s31: '12' }
  expect(complete('Volleyball', score).winner).toBe(0)
  expect(complete('Volleyball', { ...score, s30: '15', s31: '14' }).error).toBeTruthy()
  expect(complete('Esports', { m10: '13', m11: '7', m20: '13', m21: '5' }).error).toMatch(/map name/)
  expect(complete('Esports', { map1: 'Ascent', m10: '13', m11: '7', map2: 'Haven', m20: '13', m21: '5' }).winner).toBe(0)
})
