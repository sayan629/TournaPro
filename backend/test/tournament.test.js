import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createApp } from '../src/app.js'
import { createTournamentRoutes } from '../src/competition/tournaments.js'
import { test } from 'node:test'
import { tournamentFields, publishState, nextStatus } from '../src/competition/tournament-rules.js'

const entry = {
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

test('tournament HTTP routes keep drafts private, publish owned drafts, and apply safe public filters', async t => {
  const owner = 'a'.repeat(24), tournamentId = 'b'.repeat(24)
  let identity, draft, query, sorting
  const model = {
    async create(data) { return draft = { ...data, _id: tournamentId, status: 'draft', updatedAt: new Date() } },
    findById: () => ({ lean: async () => draft }),
    findOne: () => ({ lean: async () => draft }),
    async findOneAndUpdate(filter, update) {
      if (filter.owner !== owner || filter.status !== draft.status) return null
      return Object.assign(draft, update)
    },
    find(filter) {
      query = filter
      return {
        sort(value) { sorting = value; return this },
        skip() { return this }, limit() { return this }, lean: async () => [],
      }
    },
    countDocuments: async () => 0,
  }
  const routes = createTournamentRoutes({
    Tournament: model, clock: () => new Date('2027-01-02'),
    authenticate(req, res, next) {
      if (!identity) return res.status(401).end()
      req.auth = { user: identity }
      next()
    },
  })
  const server = createApp({ config: {}, databaseReady: () => true, log: () => {},
    mountRoutes: api => api.use('/tournaments', routes) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const call = (path = '', body) => fetch('http://127.0.0.1:' + server.address().port + '/api/v1/tournaments' + path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(identity && { Authorization: 'Bearer test' }), 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  identity = { _id: owner, role: 'organizer' }
  assert.equal((await call('', { ...entry, sport: 'Badminton', entryType: 'pair', config: { bestOf: 3, points: 21 } })).status, 201)
  identity = null
  assert.equal((await call('/' + tournamentId)).status, 404)
  identity = { _id: 'f'.repeat(24), role: 'organizer' }
  assert.equal((await call('/' + tournamentId + '/publish', {})).status, 403)
  identity = { _id: owner, role: 'organizer' }
  assert.equal((await call('/' + tournamentId + '/publish', {})).status, 200)
  identity = null
  assert.equal((await call('/' + tournamentId)).status, 200)
  assert.equal((await call('?q=%2E%2A&sport=Badminton&location=Pune&sort=updated&page=2')).status, 200)
  assert.equal(query.visibility, 'public')
  assert.equal(query.name.$regex, '\\.\\*')
  assert.equal(query.location.$regex, '^Pune$')
  assert.equal(query.sport, 'Badminton')
  assert.equal(sorting.updatedAt, -1)
  assert.equal((await call('?status=draft')).status, 400)
})
