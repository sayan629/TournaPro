import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tournamentFields, publishState, nextStatus } from '../src/competition/tournament-rules.js'

export const entry = {
  name: 'Tournament Cup', slug: 'tournament-cup', description: 'Fixture preview', format: 'round_robin',
  visibility: 'public', capacity: 8, opens: '2027-01-01T00:00:00Z', closes: '2027-01-10T00:00:00Z',
  start: '2027-01-11T00:00:00Z', end: '2027-01-15T00:00:00Z', location: 'Pune', venue: 'City Hall', timezone: 'Asia/Kolkata',
}

test('each sport validates its own settings and compatible participation', () => {
  for (const [sport, entryType, config] of [
    ['Cricket', 'team', { overs: 20, playingXI: 11 }],
    ['Football', 'team', { duration: 90, extraTime: true, penalties: true }],
    ['Badminton', 'pair', { bestOf: 3, points: 21 }],
    ['Basketball', 'team', { periods: 4, periodLength: 10, overtime: 5 }],
    ['Volleyball', 'team', { bestOf: 5, setPoints: 25, decidingPoints: 15 }],
    ['Esports', 'individual', { title: 'Game', platform: 'PC', region: 'Asia', bestOf: 3 }],
  ]) {
    const input = { ...entry, sport, entryType, config, ...(entryType === 'team' && { minRoster: 11, maxRoster: 15 }) }
    assert.equal(tournamentFields(input).sport, sport)
    assert.throws(() => tournamentFields({ ...input, config: { ...config, unknown: true } }), /supported fields/)
  }
  assert.throws(() => tournamentFields({ ...entry, sport: 'Badminton', entryType: 'team' }), /entry type/)
  assert.throws(() => tournamentFields({ ...entry, sport: 'Volleyball', entryType: 'team',
    config: { bestOf: 5, setPoints: 15, decidingPoints: 15 } }), /Deciding sets/)
})

test('publish and transitions respect dates and block invalid lifecycle changes', () => {
  const event = { opens: new Date(entry.opens), closes: new Date(entry.closes), start: new Date(entry.start) }
  assert.equal(publishState(event, new Date('2027-01-02')), 'registration_open')
  assert.equal(publishState(event, new Date('2026-12-31')), 'upcoming')
  assert.throws(() => publishState(event, new Date('2027-01-20')), /start time/)
  assert.throws(() => nextStatus({ ...event, status: 'completed' }, 'registration_open', new Date('2027-01-03')), /transition/)
  assert.throws(() => nextStatus({ ...event, status: 'upcoming' }, 'ongoing', new Date('2027-01-03')), /start time/)
})
