import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { readConfig, readAuthConfig } from '../src/config.js'
import { startServer } from '../src/startup.js'
import { mongoAuthStore } from '../src/auth-models.js'
import { createTokens } from '../src/tokens.js'
import { googleAccount } from '../src/google-auth.js'

if (process.env.TOURNAPRO_LIVE_VERIFY !== 'isolated-collections') throw new Error('Explicit isolated verification required.')
// Separate test servers keep each batch within the normal per-IP code limit.
if (!process.argv.slice(2).some(arg => arg.startsWith('--batch=') || arg.startsWith('--sport=') || arg === '--public-only')) {
  for (const batch of [1, 2]) {
    const child = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), '--batch=' + batch], { stdio: 'inherit' })
    const [code] = await once(child, 'exit')
    if (code !== 0) process.exit(code || 1)
  }
  process.exit(0)
}
const prefix = 'tp_verify_' + randomUUID().replaceAll('-', '') + '_'
const config = { ...readConfig(), auth: readAuthConfig(), port: 0, host: '127.0.0.1' }
// Isolated test sessions must survive normal API rate-limit waits.
config.auth.expiresIn = 3600
let database, running
try {
  running = await startServer(config, { connect: async uri => {
    database = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 8000, bufferCommands: false })
    await database.asPromise()
    const original = database.model.bind(database)
    database.model = (name, schema, collection, options) => original(name, schema, schema ? prefix + name.toLowerCase() : collection, options)
    return database
  }, log: () => {} })
  const base = 'http://127.0.0.1:' + running.server.address().port + '/api/v1'
  async function call(path, method = 'GET', token, body, expected = 200) {
    let response
    for (let attempt = 0; attempt < 5; attempt++) {
      response = await fetch(base + path, { method, headers: {
        ...(token && { Authorization: 'Bearer ' + token }), ...(body !== undefined && { 'Content-Type': 'application/json' }),
      }, body: body === undefined ? undefined : JSON.stringify(body) })
      if (response.status !== 429) break
      const seconds = Number(response.headers.get('retry-after')) || 60
      console.log('Waiting for the API rate limit window before continuing.')
      await new Promise(resolve => setTimeout(resolve, (seconds + 1) * 1000))
    }
    assert.equal(response.status, expected, path + ' returned ' + response.status)
    if (response.status !== 204) return (await response.json()).data
  }
  const store = await mongoAuthStore(database), tokens = createTokens(config.auth, store)
  const owner = await store.createUser({ fullName: 'Audit Organizer', email: 'owner@example.test', role: 'organizer', passwordHash: 'test-only-unusable' })
  const ownerToken = await tokens.issue(owner)
  async function player(i, role = 'player') {
    const user = await googleAccount(store, { sub: 'audit-' + i, email: 'audit' + i + '@example.test', email_verified: true, name: 'Audit Player ' + i }, undefined, role)
    return { id: String(user._id), token: await tokens.issue(user, 'google') }
  }
  const managers = await Promise.all(Array.from({ length: 8 }, (_, i) => player(i, 'team_manager')))
  const members = await Promise.all(Array.from({ length: 4 }, (_, i) => player(20 + i)))
  const cases = [
    ['Cricket', 'team', { overs: 1, playingXI: 2 }, { innings: [{ side: 0, runs: 6, wickets: 0, overs: '1.0' }, { side: 1, runs: 7, wickets: 0, overs: '0.5' }] }],
    ['Football', 'team', { duration: 90, extraTime: false, penalties: false }, { goals: [2, 1] }],
    ['Badminton', 'individual', { bestOf: 3, points: 21 }, { games: [[21, 10], [21, 14]] }],
    ['Basketball', 'team', { periods: 4, periodLength: 10, overtime: 5 }, { quarters: [[20, 10], [20, 10], [20, 10], [20, 10]] }],
    ['Volleyball', 'team', { bestOf: 3, setPoints: 25, decidingPoints: 15 }, { sets: [[25, 10], [25, 12]] }],
    ['Esports', 'individual', { title: 'Test', platform: 'PC', region: 'Asia', bestOf: 1 }, { maps: [{ name: 'Arena', rounds: [13, 5], finished: true }] }],
  ]
  const now = Date.now(), date = offset => new Date(now + offset).toISOString(), codes = new Set()
  async function play(match, score) {
    const path = '/matches/' + match._id + '/actions'
    await call(path, 'POST', ownerToken, { action: 'start' })
    await call(path, 'POST', ownerToken, { action: 'score', score })
    return call(path, 'POST', ownerToken, { action: 'complete' })
  }
  const selectedSport = process.argv.find(arg => arg.startsWith('--sport='))?.slice(8)
  const batch = process.argv.find(arg => arg.startsWith('--batch='))?.slice(8)
  for (const [index, [sport, entryType, settings, score]] of (process.argv.includes('--public-only') ? [] : cases).entries()) {
    if (selectedSport && sport !== selectedSport) continue
    if (batch === '1' && index >= 3 || batch === '2' && index < 3) continue
    const group = managers.slice(index < 3 ? 0 : 4, index < 3 ? 4 : 8)
    const event = await call('/tournaments', 'POST', ownerToken, {
      name: 'Audit ' + sport, slug: 'audit-' + sport.toLowerCase(), sport, entryType,
      format: 'groups_then_knockout', visibility: 'private', capacity: 4,
      ...(entryType === 'team' && { minRoster: 2, maxRoster: 2 }),
      opens: date(-60000), closes: date(3600000), start: date(7200000), end: date(86400000),
      location: 'Test', venue: 'Test', timezone: 'UTC', description: 'Isolated audit', config: settings,
    }, 201)
    const path = '/tournaments/' + event._id
    await call(path + '/publish', 'POST', ownerToken, {})
    const { code } = await call(path + '/access-code', 'GET', ownerToken)
    assert.match(code, /^\d{4}$/); assert.ok(!codes.has(code)); codes.add(code)
    await call(path, 'GET', group[0].token, undefined, 404)
    await call(path + '/registrations', 'POST', group[0].token, {}, 404)
    for (const person of group) await call('/tournament-access/redeem', 'POST', person.token, { code })
    const visible = await call(path, 'GET', group[0].token)
    assert.equal(visible.sport, sport)
    for (const [slot, person] of group.entries()) {
      let teamId
      if (entryType === 'team') {
        const team = await call('/teams', 'POST', person.token, { name: sport + ' Team ' + slot, sport, location: 'Test' }, 201)
        teamId = team._id
        await call('/teams/' + teamId + '/members', 'POST', person.token, { userId: members[slot].id }, 201)
      }
      const entry = await call(path + '/registrations', 'POST', person.token, teamId ? { teamId } : {}, 201)
      await call('/registrations/' + entry._id + '/decision', 'PATCH', ownerToken, { status: 'approved' })
    }
    await call(path + '/status', 'PATCH', ownerToken, { status: 'registration_closed' })
    await call(path + '/fixtures/generate', 'POST', ownerToken, {}, 201)
    const fixtures = await call(path + '/fixtures?limit=100', 'GET', group[0].token)
    for (const match of fixtures.items.filter(item => item.stage === 'group')) await play(match, score)
    const standings = await call(path + '/standings?limit=100', 'GET', group[0].token)
    assert.equal(standings.items.length, 4)
    assert.ok(standings.items.every(row => row.played === 1 && row.qualification === 'qualified'))
    const bracket = await call(path + '/bracket?limit=100', 'GET', group[0].token)
    const semis = bracket.items.filter(item => item.round === 1)
    assert.equal(semis.length, 2)
    for (const match of semis) await play(match, score)
    const final = (await call(path + '/bracket?limit=100', 'GET', group[0].token)).items.find(item => item.round === 2)
    assert.ok(final.sides.every(Boolean))
    await play(final, score)
    assert.ok((await call(path + '/bracket?limit=100', 'GET', group[0].token)).champion)
    const stats = await call(path + '/statistics?limit=100', 'GET', group[0].token)
    assert.equal(stats.completed, 5); assert.equal(stats.items.length, 4)
    await call(path + '/access-code', 'POST', ownerToken, { action: 'revoke' })
    await call(path + '/statistics', 'GET', group[0].token, undefined, 404)
    console.log(sport + ': private registration, approval, group standings, knockout advancement, results and statistics verified.')
  }
  if (batch !== '1') {
  const publicEvent = await call('/tournaments', 'POST', ownerToken, {
    name: 'Public audit', slug: 'public-audit', sport: 'Badminton', entryType: 'individual',
    format: 'round_robin', visibility: 'public', capacity: 2, opens: date(-60000), closes: date(3600000),
    start: date(7200000), end: date(86400000), location: 'Test', venue: 'Test', timezone: 'UTC',
    description: 'Isolated spectator test', config: { bestOf: 3, points: 21 },
  }, 201)
  const publicPath = '/tournaments/' + publicEvent._id
  await call(publicPath + '/publish', 'POST', ownerToken, {})
  for (const person of managers.slice(0, 2)) {
    const entry = await call(publicPath + '/registrations', 'POST', person.token, {}, 201)
    await call('/registrations/' + entry._id + '/decision', 'PATCH', ownerToken, { status: 'approved' })
  }
  await call(publicPath + '/status', 'PATCH', ownerToken, { status: 'registration_closed' })
  await call(publicPath + '/fixtures/generate', 'POST', ownerToken, {}, 201)
  const publicMatch = (await call(publicPath + '/fixtures')).items[0]
  await play(publicMatch, { games: [[21, 10], [21, 14]] })
  assert.equal((await call('/matches/' + publicMatch._id)).status, 'completed')
  assert.equal((await call(publicPath + '/statistics')).completed, 1)
  await call('/matches/' + publicMatch._id + '/actions', 'POST', undefined, { action: 'start' }, 401)
  console.log('Public spectator results and read-only permissions verified.')
  }
  console.log('Isolated journeys passed. Google consent was not simulated as a real OAuth exchange.')
} catch (error) {
  console.error('Final isolated audit failed:', error.name, String(error.message).split('\n')[0].replace(/mongodb(?:\+srv)?:\/\/\S+/g, '[redacted]'))
  process.exitCode = 1
} finally {
  if (database) for (const model of Object.values(database.models)) {
    if (model.collection.name.startsWith(prefix)) await model.collection.drop().catch(() => {})
  }
  if (running) await running.close()
  else await database?.destroy().catch(() => {})
}
