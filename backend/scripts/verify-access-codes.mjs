import assert from 'node:assert/strict'
import { randomUUID, randomBytes, createHmac } from 'node:crypto'
import mongoose from 'mongoose'
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { readConfig, readAuthConfig } from '../src/config.js'
import { startServer } from '../src/startup.js'
import { mongoAuthStore } from '../src/auth-models.js'
import { googleAccount } from '../src/google-auth.js'
import { createTokens } from '../src/tokens.js'
import { newCode, codeFromSeed } from '../src/competition/access-codes.js'

if (process.env.TOURNAPRO_LIVE_VERIFY !== 'isolated-collections') throw new Error('Explicit isolated verification required.')
const prefix = 'tp_verify_' + randomUUID().replaceAll('-', '') + '_'
const config = { ...readConfig(), auth: readAuthConfig(), port: 0, host: '127.0.0.1', origin: 'http://127.0.0.1:5189' }
let database, running, browser, vite
try {
  running = await startServer(config, { connect: async uri => {
    database = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 8000, bufferCommands: false })
    await database.asPromise()
    const original = database.model.bind(database)
    database.model = (name, schema, collection, options) => original(name, schema, schema ? prefix + name.toLowerCase() : collection, options)
    return database
  }, log: () => {} })
  const backend = 'http://127.0.0.1:' + running.server.address().port
  const base = backend + '/api/v1'
  const store = await mongoAuthStore(database)
  const tokens = createTokens(config.auth, store)
  const owner = await store.createUser({ fullName: 'Isolated Organizer', email: 'owner@example.test', role: 'organizer', passwordHash: randomBytes(32).toString('hex') })
  const ownerToken = await tokens.issue(owner)
  // These test-only identities exercise the real application session boundary without claiming Google consent.
  async function player(index) {
    const user = await googleAccount(store, { sub: 'isolated-' + index, email: 'player' + index + '@example.test', email_verified: true, name: 'Isolated Player ' + index })
    return tokens.issue(user, 'google')
  }
  const viewers = await Promise.all([player(1), player(2), player(3)])
  async function call(path, method = 'GET', token, body, expected = 200) {
    const response = await fetch(base + path, { method, headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) })
    assert.equal(response.status, expected, path + ' HTTP ' + response.status)
    return (await response.json()).data
  }
  const now = Date.now(), date = offset => new Date(now + offset).toISOString()
  const configurations = [
    ['Cricket', 'team', { overs: 2, playingXI: 2 }],
    ['Football', 'team', { duration: 90, extraTime: false, penalties: false }],
    ['Badminton', 'individual', { bestOf: 3, points: 21 }],
    ['Basketball', 'team', { periods: 4, periodLength: 10, overtime: 5 }],
    ['Volleyball', 'team', { bestOf: 3, setPoints: 25, decidingPoints: 15 }],
    ['Esports', 'individual', { title: 'Test', platform: 'PC', region: 'Asia', bestOf: 1 }],
  ]
  const codes = new Set(), events = []
  for (const [index, [sport, entryType, settings]] of configurations.entries()) {
    const event = await call('/tournaments', 'POST', ownerToken, { name: 'Isolated ' + sport, slug: 'isolated-' + sport.toLowerCase(), sport, entryType, format: 'round_robin', visibility: 'private', capacity: 4, ...(entryType === 'team' && { minRoster: 2, maxRoster: 4 }), opens: date(-60000), closes: date(3600000), start: date(7200000), end: date(86400000), location: 'Test', venue: 'Test', timezone: 'UTC', description: 'Isolated code test', config: settings }, 201)
    const path = '/tournaments/' + event._id
    await call(path + '/publish', 'POST', ownerToken, {})
    const { code } = await call(path + '/access-code', 'GET', ownerToken)
    assert.match(code, /^\d{4}$/)
    assert.ok(!codes.has(code), 'Active codes unique across six sports')
    codes.add(code); events.push({ path, id: event._id, code })
    const viewer = viewers[index < 3 ? 0 : 1]
    await call(path, 'GET', viewer, undefined, 404)
    await call('/tournament-access/redeem', 'POST', viewer, { code })
    const visible = await call(path, 'GET', viewer)
    assert.equal(visible.sport, sport)
    for (const suffix of ['/fixtures', '/standings', '/bracket', '/participant-labels', '/announcements']) await call(path + suffix, 'GET', viewer)
    console.log(sport + ': unique published code and private competition access verified.')
  }
  const first = events[0]
  const record = await database.models.TournamentCode.findById(first.id).select('+hash').lean()
  await assert.rejects(database.models.TournamentCode.create({ _id: new mongoose.Types.ObjectId(), status: 'active', hash: record.hash }), error => error.code === 11000)
  const secret = createHmac('sha256', config.auth.codeSecret).update('tournament-code-key:v1').digest('hex')
  let leading
  for (let i = 0; i < 10000; i++) {
    const candidate = newCode(secret, 'isolated-leading-zero-' + i)
    const code = codeFromSeed(secret, candidate.seed)
    if (code.startsWith('0') && !codes.has(code)) { leading = { ...candidate, code }; break }
  }
  assert.ok(leading)
  const { code: leadingCode, ...fields } = leading
  await database.models.TournamentCode.updateOne({ _id: first.id }, { $set: fields })
  assert.equal((await call(first.path + '/access-code', 'GET', ownerToken)).code, leadingCode)
  vite = await preview({ preview: { host: '127.0.0.1', port: 5189, strictPort: true, proxy: { '/api': backend, '/socket.io': { target: backend, ws: true } } } })
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const organizerPage = await browser.newPage()
  await organizerPage.goto(config.origin + '/login')
  await organizerPage.evaluate(token => sessionStorage.setItem('tournapro.accessToken', token), ownerToken)
  await organizerPage.goto(config.origin + '/organizer/tournaments/isolated-cricket')
  await organizerPage.getByText(leadingCode, { exact: true }).waitFor()
  await organizerPage.getByRole('button', { name: 'Copy code', exact: true }).waitFor()
  const playerPage = await browser.newPage({ viewport: { width: 390, height: 900 } })
  await playerPage.goto(config.origin + '/login')
  await playerPage.evaluate(token => sessionStorage.setItem('tournapro.accessToken', token), viewers[2])
  await playerPage.goto(config.origin + '/dashboard')
  await playerPage.getByLabel('Tournament code', { exact: true }).fill(leadingCode)
  await playerPage.getByRole('button', { name: 'Join tournament', exact: true }).click()
  await playerPage.getByRole('heading', { name: 'Isolated Cricket', exact: true }).waitFor()
  await playerPage.getByText('Live updates connected', { exact: true }).waitFor()
  await playerPage.goto(config.origin + '/dashboard')
  await playerPage.getByRole('link', { name: 'Isolated Cricket', exact: false }).waitFor()
  assert.ok(await playerPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await call(first.path, 'GET', viewers[2])
  await call(first.path + '/status', 'PATCH', ownerToken, { status: 'suspended' })
  assert.equal((await call(first.path + '/access-code', 'GET', ownerToken)).status, 'revoked')
  await call(first.path, 'GET', viewers[2], undefined, 404)
  assert.ok(await database.models.AuditLog.exists({ target: first.id, action: 'tournament.code_revoked' }))
  console.log('Atlas unique index, organizer code display, mobile leading-zero redemption, accessible dashboard and audited suspension revocation verified.')
} catch (error) {
  console.error('Access-code isolated verification failed:', error.name,
    String(error.message).split('\n')[0].replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[redacted]'))
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {})
  await vite?.close().catch(() => {})
  if (database) for (const model of Object.values(database.models)) if (model.collection.name.startsWith(prefix)) await model.collection.drop().catch(() => {})
  if (running) await running.close()
  else await database?.destroy().catch(() => {})
}
