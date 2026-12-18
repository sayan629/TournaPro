import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import { createApp } from '../src/app.js'
import { createAuth } from '../src/auth.js'
import { authModels } from '../src/auth-models.js'
import { requireRole } from '../src/tokens.js'
import { createTokens } from '../src/tokens.js'
import { isLocalResetDatabase } from '../src/recovery.js'
import { memoryAuthStore } from './memory-store.js'

const password = 'synthetic-passphrase'

async function harness(t, deliverReset) {
  let now = Date.now()
  const store = memoryAuthStore()
  const config = { secret: randomBytes(48).toString('base64url'), bcryptRounds: 4, expiresIn: 60, resetTtl: 60 }
  const auth = await createAuth({ config, store, clock: () => now, deliverReset })
  const app = createApp({ config: { origin: 'http://localhost:5173' }, databaseReady: () => true, log: () => {}, mountRoutes(api) {
    api.use('/auth', auth.router)
    api.get('/test-role', auth.authenticate, requireRole('admin'), (_req, res) => res.status(204).end())
  } })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  async function call(path, { body, token, method = body ? 'POST' : 'GET' } = {}) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/v1' + path, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    })
    return { status: response.status, headers: response.headers, result: response.status === 204 ? null : await response.json() }
  }
  return { call, store, config, advance: ms => { now += ms } }
}

test('registration canonicalizes email, uses bcrypt and rejects duplicates and role fields', async t => {
  const { call, store } = await harness(t)
  const body = { fullName: 'Example Player', email: '  PLAYER@EXAMPLE.TEST  ', password }
  const registered = await call('/auth/register', { body })
  assert.equal(registered.status, 201)
  assert.equal(registered.result.data.user.email, 'player@example.test')
  assert.equal(registered.result.data.user.role, 'player')
  assert.equal(Object.hasOwn(registered.result.data.user, 'passwordHash'), false)
  const stored = [...store.users.values()][0]
  assert.notEqual(stored.passwordHash, password)
  assert.equal(await bcrypt.compare(password, stored.passwordHash), true)
  assert.equal((await call('/auth/register', { body: { ...body, email: 'player@example.test' } })).status, 409)
  assert.equal((await call('/auth/register', { body: { ...body, role: 'admin' } })).status, 400)
  assert.equal((await call('/auth/register', { body: { ...body, password: '🍀'.repeat(19) } })).status, 400)
})

test('registration accepts six-character passwords and rejects shorter passwords', async t => {
  const { call } = await harness(t)
  const body = { fullName: 'Example Player', email: 'six@example.test' }
  assert.equal((await call('/auth/register', { body: { ...body, password: 'Abc12' } })).status, 400)
  assert.equal((await call('/auth/register', { body: { ...body, password: 'Abc123' } })).status, 201)
  assert.equal((await call('/auth/login', { body: { email: body.email, password: 'Abc123' } })).status, 200)
})

test('account deletion requires confirmation and password, anonymizes identity and revokes sessions', async t => {
  const { call, store } = await harness(t)
  const email = 'delete@example.test'
  await call('/auth/register', { body: { fullName: 'Delete Example', email, password } })
  const login = () => call('/auth/login', { body: { email, password } })
  const token = (await login()).result.data.accessToken
  const other = (await login()).result.data.accessToken
  const remove = body => call('/auth/me', { method: 'DELETE', token, body })
  assert.equal((await remove({ confirmation: 'no', password })).status, 400)
  assert.equal((await remove({ confirmation: 'DELETE', password: 'wrong' })).status, 403)
  assert.equal((await remove({ confirmation: 'DELETE', password })).status, 204)
  assert.equal((await call('/auth/me', { token })).status, 401)
  assert.equal((await call('/auth/me', { token: other })).status, 401)
  const deleted = [...store.users.values()][0]
  assert.equal(deleted.fullName, 'Deleted user')
  assert.equal(deleted.passwordHash, undefined)
  assert.equal(deleted.status, 'inactive')
  assert.equal((await call('/auth/register', { body: { fullName: 'New Example', email, password } })).status, 201)
})

test('Google deletion requires recent sign-in and the last active administrator is protected', async t => {
  const { call, store, config, advance } = await harness(t)
  config.expiresIn = 3600
  const user = await store.createUser({ fullName: 'Admin Example', email: 'admin@example.test', googleSubject: 'test-subject' })
  user.role = 'admin'
  const token = await createTokens(config, store).issue(user, 'google')
  const remove = () => call('/auth/me', { method: 'DELETE', token, body: { confirmation: 'DELETE' } })
  assert.equal((await remove()).result.error.code, 'LAST_ADMIN')
  user.role = 'player'
  advance(601_000)
  assert.equal((await remove()).result.error.code, 'RECENT_SIGN_IN_REQUIRED')
})

test('registration permits team managers and organizers but never administrators', async t => {
  const { call } = await harness(t)
  for (const role of ['team_manager', 'organizer']) {
    const body = { fullName: 'Example User', email: role + '@example.test', password, role }
    const registered = await call('/auth/register', { body })
    assert.equal(registered.status, 201)
    assert.equal(registered.result.data.user.role, role)
    const login = await call('/auth/login', { body: { email: body.email, password } })
    assert.equal((await call('/auth/me', { token: login.result.data.accessToken })).result.data.user.role, role)
    assert.equal((await call('/test-role', { token: login.result.data.accessToken })).status, 403)
  }
  for (const role of ['admin', 'guest', ['organizer'], null]) {
    assert.equal((await call('/auth/register', { body: { fullName: 'Example User', email: 'invalid@example.test', password, role } })).status, 400)
  }
})

test('login, /me, server-side roles, and per-session logout', async t => {
  const { call, store } = await harness(t)
  await call('/auth/register', { body: { fullName: 'Example Player', email: 'player@example.test', password } })
  assert.equal((await call('/auth/login', { body: { email: 'player@example.test', password: 'wrong' } })).status, 401)
  assert.equal((await call('/auth/login', { body: { email: 'missing@example.test', password } })).result.error.code, 'INVALID_CREDENTIALS')
  const login = await call('/auth/login', { body: { email: 'player@example.test', password } })
  const token = login.result.data.accessToken
  assert.equal(login.headers.get('cache-control'), 'no-store')
  assert.equal((await call('/auth/me', { token })).result.data.user.role, 'player')
  assert.equal((await call('/test-role', { token })).status, 403)
  const second = (await call('/auth/login', { body: { email: 'player@example.test', password } })).result.data.accessToken
  assert.equal((await call('/auth/logout', { token, method: 'POST' })).status, 204)
  assert.equal((await call('/auth/me', { token })).status, 401)
  assert.equal((await call('/auth/me', { token: second })).status, 200)
  const user = [...store.users.values()][0]
  user.role = 'admin'
  assert.equal((await call('/test-role', { token: second })).status, 204)
  user.status = 'suspended'
  assert.equal((await call('/auth/me', { token: second })).status, 403)
  assert.equal((await call('/auth/login', { body: { email: user.email, password } })).status, 403)
})

test('missing, malformed, incorrectly signed, and expired access tokens fail', async t => {
  const { call, advance } = await harness(t)
  await call('/auth/register', { body: { fullName: 'Example Player', email: 'player@example.test', password } })
  const { result } = await call('/auth/login', { body: { email: 'player@example.test', password } })
  const token = result.data.accessToken
  const incorrect = jwt.sign(jwt.decode(token), randomBytes(48).toString('base64url'))
  for (const candidate of [undefined, 'malformed', incorrect]) assert.equal((await call('/auth/me', { token: candidate })).status, 401)
  advance(61_000)
  assert.equal((await call('/auth/me', { token })).result.error.code, 'INVALID_TOKEN')
})

test('authentication attempts are rate limited', async t => {
  const { call } = await harness(t)
  for (let index = 0; index < 20; index++) {
    assert.equal((await call('/auth/login', { body: {} })).status, 400)
  }
  assert.equal((await call('/auth/login', { body: {} })).status, 429)
})

test('Mongoose schema validates roles and defines unique emails and expiring sessions', async () => {
  const connection = mongoose.createConnection()
  const { User, Session } = authModels(connection)
  const candidate = new User({ fullName: '  Example Player  ', email: 'PLAYER@EXAMPLE.TEST', passwordHash: 'internal-only' })
  await candidate.validate()
  assert.equal(candidate.email, 'player@example.test')
  assert.equal(candidate.role, 'player')
  assert.equal(Object.hasOwn(candidate.toJSON(), 'passwordHash'), false)
  assert.ok(User.schema.indexes().some(([fields, config]) => fields.email === 1 && config.unique))
  assert.ok(Session.schema.indexes().some(([fields, config]) => fields.expiresAt === 1 && config.expireAfterSeconds === 0))
  candidate.role = 'superuser'
  await assert.rejects(candidate.validate(), /role/)
  await connection.destroy()
})

test('forgot-password does not disclose whether an email exists or claim delivery', async t => {
  const { call } = await harness(t)
  await call('/auth/register', { body: { fullName: 'Example Player', email: 'player@example.test', password } })
  const known = await call('/auth/forgot-password', { body: { email: 'player@example.test' } })
  const unknown = await call('/auth/forgot-password', { body: { email: 'unknown@example.test' } })
  assert.equal(known.status, 202)
  assert.equal(unknown.status, 202)
  assert.deepEqual(known.result, unknown.result)
  assert.deepEqual(known.result.data, { message: 'Email delivery is not configured.', delivery: 'not_configured' })
})

test('reset tokens are hashed, replaced on reissue, single-use, and revoke old sessions', async t => {
  const outbox = []
  const { call, store } = await harness(t, receipt => outbox.push(receipt))
  const email = 'player@example.test'
  await call('/auth/register', { body: { fullName: 'Example Player', email, password } })
  const login = await call('/auth/login', { body: { email, password } })
  const oldSession = login.result.data.accessToken
  const requestReset = () => call('/auth/forgot-password', { body: { email } })
  await requestReset()
  await requestReset()
  const expiredByReplacement = outbox[0].token
  const token = outbox[1].token
  const user = [...store.users.values()][0]
  assert.match(user.resetTokenHash, /^[a-z0-9]{64}$/)
  assert.notEqual(user.resetTokenHash, token)
  const changed = 'New123'
  const reset = candidate => call('/auth/reset-password', { body: { token: candidate, password: changed } })
  assert.equal((await reset(expiredByReplacement)).status, 400)
  const concurrent = await Promise.all([reset(token), reset(token)])
  assert.deepEqual(concurrent.map(item => item.status).sort(), [200, 400])
  assert.equal((await call('/auth/me', { token: oldSession })).status, 401)
  assert.equal((await call('/auth/login', { body: { email, password } })).status, 401)
  assert.equal((await call('/auth/login', { body: { email, password: changed } })).status, 200)
})

test('reset tokens expire at the configured deadline and the development CLI rejects remote databases', async t => {
  const outbox = []
  const { call, advance } = await harness(t, receipt => outbox.push(receipt))
  const email = 'player@example.test'
  await call('/auth/register', { body: { fullName: 'Example Player', email, password } })
  await call('/auth/forgot-password', { body: { email } })
  advance(60_001)
  const result = await call('/auth/reset-password', { body: { token: outbox[0].token, password: 'new-synthetic-password' } })
  assert.equal(result.result.error.code, 'INVALID_RESET_TOKEN')
  assert.equal(isLocalResetDatabase('mongodb://127.0.0.1:27017/tournapro_dev'), true)
  assert.equal(isLocalResetDatabase('mongodb://127.0.0.1:27017/production'), false)
  assert.equal(isLocalResetDatabase('mongodb+srv://example.test/tournapro'), false)
  assert.equal(isLocalResetDatabase('mongodb://localhost:27017/tournapro?replicaSet=other'), false)
})

test('profile updates are authenticated and reject role changes', async t => {
  const { call } = await harness(t)
  const email = 'profile@example.test'
  await call('/auth/register', { body: { fullName: 'Example Player', email, password } })
  const token = (await call('/auth/login', { body: { email, password } })).result.data.accessToken
  assert.equal((await call('/auth/me', { method: 'PATCH', body: { bio: 'Hello' } })).status, 401)
  assert.equal((await call('/auth/me', { method: 'PATCH', token, body: { role: 'admin' } })).status, 400)
  const saved = await call('/auth/me', { method: 'PATCH', token, body: { fullName: 'Updated Player', location: 'Pune', bio: 'Hello', updates: false } })
  assert.equal(saved.status, 200)
  assert.equal(saved.result.data.user.updates, false)
  assert.equal((await call('/auth/me', { token })).result.data.user.fullName, 'Updated Player')
})
