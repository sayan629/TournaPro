import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { createApp } from '../src/app.js'
import { createFixtureRoutes } from '../src/matches/fixtures.js'
import { createMatchRoutes } from '../src/matches/match-routes.js'

test('organizer can generate once and publish a result that advances a bracket entry', async t => {
  const tournament = 'a'.repeat(24), owner = 'b'.repeat(24)
  const approved = Array.from({length: 4}, (_, index) => String(index + 1).padStart(24, '0'))
  const event = {
    _id: tournament, owner, format: 'single_elimination', sport: 'Football', status: 'ongoing',
    config: { duration: 90, extraTime: false, penalties: true }, async save() {},
  }
  const matches = [], audits = []
  const socketSignals = []
  const database = { transaction: operation => operation({}) }
  const models = {
    Tournament: { findOneAndUpdate: async () => event },
    TournamentRegistration: {
      exists: () => ({ session: async () => null }),
      find(filter) {
        assert.equal(filter.status, 'approved')
        const cursor = { sort: () => cursor, limit: () => cursor, session: () => cursor,
          lean: async () => approved.map(_id => ({ _id })) }
        return cursor
      },
    },
    Group: { insertMany: async () => assert.fail('Single elimination must not create groups') },
    Match: {
      async insertMany(rows) { matches.push(...rows.map((value, i) => ({ ...value, _id: String(i + 10).padStart(24,'0'), async save() {} }))) },
      findById: value => ({ session: async () => matches.find(match => match._id === value) }),
      findOne: filter => ({ session: async () => matches.find(match => match.key === filter.key) }),
    },
    MatchAudit: { create: async ([row]) => audits.push(row) },
  }
  const settings = { database, models, changed: update => socketSignals.push(update), authenticate(req, _res, next) {
    req.auth = { user: { _id: req.get('X-Test-User'), role: req.get('X-Test-Role') } }
    next()
  } }
  const server = createApp({ config: {}, databaseReady: () => true, log: () => {}, mountRoutes(api) {
    api.use(createFixtureRoutes(settings))
    api.use(createMatchRoutes(settings))
  } }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const call = (path, body, user = owner, role = 'organizer') => fetch(
    'http://127.0.0.1:' + server.address().port + '/api/v1' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Test-User': user, 'X-Test-Role': role },
      body: JSON.stringify(body),
    })
  const generate = '/tournaments/' + tournament + '/fixtures/generate'
  assert.equal((await call(generate, {}, 'c'.repeat(24))).status, 403)
  assert.equal((await call(generate, {})).status, 201)
  assert.equal((await call(generate, {})).status, 409)
  assert.equal(matches.length, 3)
  const [semi, , final] = matches
  const actions = '/matches/' + semi._id + '/actions'
  assert.equal((await call(actions, { action: 'start' }, owner, 'player')).status, 403)
  assert.equal((await call(actions, { action: 'start' })).status, 200)
  assert.equal((await call(actions, { action: 'complete', score: { goals: [1,1] } })).status, 400)
  assert.equal((await call(actions, { action: 'complete', score: { goals: [2,0] } })).status, 200)
  assert.equal(final.sides[0], semi.sides[0])
  assert.equal((await call(actions, { action: 'complete', score: { goals: [2,0] } })).status, 409)
  assert.deepEqual(audits.map(row => row.action), ['start', 'complete'])
  assert.deepEqual(socketSignals.map(row => row.type), ['fixtures.published', 'match.start', 'match.complete'])
})
