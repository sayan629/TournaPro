import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { createApp } from '../src/app.js'
import { createRegistrationRoutes, registrationInput, registrationOpen } from '../src/competition/registrations.js'

test('registration validates pair identity and enforces end-exclusive windows', () => {
  const user = 'b'.repeat(24)
  assert.throws(() => registrationInput({ entryType: 'pair' }, { partnerId: user }, user), /different/)
  assert.throws(() => registrationInput({ entryType: 'individual' }, { teamId: user }, user), /team entries/)
  const event = { status: 'registration_open', opens: new Date(1000), closes: new Date(2000) }
  assert.equal(registrationOpen(event, new Date(1000)), true)
  assert.equal(registrationOpen(event, new Date(2000)), false)
})

test('one remaining place admits one request and a withdrawal releases it', async t => {
  const event = { _id: 'a'.repeat(24), owner: 'f'.repeat(24), visibility: 'public', capacity: 2, occupied: 1,
    status: 'registration_open', entryType: 'individual', opens: new Date(1000), closes: new Date(3000), start: new Date(4000) }
  const entries = new Map()
  let last = Promise.resolve()
  const connection = { transaction(work) {
    const result = last.then(async () => {
      const occupied = event.occupied
      try { return await work({}) }
      catch (error) { event.occupied = occupied; throw error }
    })
    last = result.catch(() => {})
    return result
  } }
  const models = {
    Tournament: {
      findById: () => ({ session: async () => event }),
      async updateOne(filter, update) {
        if (filter.$expr && event.occupied >= event.capacity) return { modifiedCount: 0 }
        event.occupied += update.$inc?.occupied || 0
        return { modifiedCount: 1, matchedCount: 1 }
      },
    },
    User: { countDocuments: ({ _id }) => ({ session: async () => _id.$in.length }) },
    TournamentRegistration: {
      async create([data]) {
        const item = { ...data, _id: (entries.size + 1).toString(16).padStart(24, '0'), status: 'pending',
          save: async () => item }
        if ([...entries.values()].some(existing => existing.applicant === data.applicant && existing.status === 'pending')) {
          throw Object.assign(new Error('Duplicate'), { code: 11000 })
        }
        entries.set(item._id, item)
        return [item]
      },
      findById: value => ({ session: async () => entries.get(value) }),
    },
  }
  const routes = createRegistrationRoutes({ connection, models, clock: () => new Date(2000), authenticate(req, _res, next) {
    req.auth = { user: { _id: req.get('X-Test-User'), role: req.get('X-Test-Role') || 'player' } }
    next()
  } })
  const server = createApp({ config: {}, databaseReady: () => true, log: () => {},
    mountRoutes: api => api.use(routes) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const call = (path, user, method = 'POST', body = {}, role = 'player') => fetch('http://127.0.0.1:' + server.address().port + '/api/v1' + path,
    { method, headers: { 'Content-Type': 'application/json', 'X-Test-User': user, 'X-Test-Role': role }, body: JSON.stringify(body) })
  const path = '/tournaments/' + event._id + '/registrations'
  const responses = await Promise.all([call(path, 'b'.repeat(24)), call(path, 'c'.repeat(24))])
  assert.deepEqual(responses.map(item => item.status).sort(), [201, 409])
  const { data: item } = await responses.find(response => response.status === 201).json()
  assert.equal((await call('/registrations/' + item._id + '/decision', 'f'.repeat(24), 'PATCH', { status: 'approved' })).status, 403)
  assert.equal((await call('/registrations/' + item._id + '/withdraw', 'd'.repeat(24))).status, 403)
  assert.equal((await call('/registrations/' + item._id + '/withdraw', item.applicant)).status, 200)
  assert.equal(event.occupied, 1)
  const replacement = await call(path, 'd'.repeat(24))
  assert.equal(replacement.status, 201)
  const entry = (await replacement.json()).data
  const decision = '/registrations/' + entry._id + '/decision'
  assert.equal((await call(decision, 'e'.repeat(24), 'PATCH', { status: 'approved' }, 'organizer')).status, 403)
  assert.equal((await call(decision, event.owner, 'PATCH', { status: 'approved' }, 'organizer')).status, 200)
  assert.equal(event.occupied, 2)
  assert.equal((await call(decision, event.owner, 'PATCH', { status: 'rejected', reason: 'Test' }, 'organizer')).status, 409)
})
