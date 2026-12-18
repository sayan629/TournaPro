import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { v2 as cloudinary } from 'cloudinary'
import { readConfig, readAuthConfig } from '../src/config.js'
import { startServer } from '../src/startup.js'
import { authModels } from '../src/auth-models.js'
import { createCloudinaryMedia } from '../src/competition/cloudinary-media.js'

// Explicitly opt in. Never target the database named in the configured URI.
if (!['isolated', 'isolated-collections'].includes(process.env.TOURNAPRO_LIVE_VERIFY)) throw new Error('Set TOURNAPro live verification opt-in.')
const prefix = 'tp_verify_' + randomUUID().replaceAll('-', '') + '_'
const databaseName = 'tournapro_phase9_verify_' + randomUUID().replaceAll('-', '')
const isolatedCollections = process.env.TOURNAPRO_LIVE_VERIFY === 'isolated-collections'
const env = { ...process.env, MEDIA_PROVIDER: 'cloudinary' }
const config = { ...readConfig(env), auth: readAuthConfig(env), host: '127.0.0.1', port: 0 }
const storage = createCloudinaryMedia(config.cloudinary)
const assets = new Map()
let database, running, stage = 'isolated database startup'
const password = randomBytes(24).toString('base64url')
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR4nGOUj9vyn4GBgYEJRIAwACCjAjQeRD+sAAAAAElFTkSuQmCC', 'base64')

try {
  running = await startServer(config, {
    connect: async uri => {
      database = mongoose.createConnection(uri, { ...(!isolatedCollections && { dbName: databaseName }), serverSelectionTimeoutMS: 8000, bufferCommands: false })
      await database.asPromise()
      if (isolatedCollections) {
        const original = database.model.bind(database)
        database.model = (name, schema, collection, options) =>
          original(name, schema, schema ? prefix + name.toLowerCase() : collection, options)
      } else assert.equal(database.name, databaseName)
      return database
    },
    log: () => {},
  })
  console.log('Isolated Atlas test namespace initialized:', isolatedCollections ? prefix : databaseName)
  const url = 'http://127.0.0.1:' + running.server.address().port + '/api/v1'
  async function call(path, { method = 'GET', token, body, raw } = {}) {
    const reply = await fetch(url + path, { method, signal: AbortSignal.timeout(30000),
      headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(raw ? { 'Content-Type': 'image/png' } : body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: raw || (body === undefined ? undefined : JSON.stringify(body)),
    })
    let response
    if (reply.headers.get('content-type')?.includes('application/json')) response = await reply.json()
    return { status: reply.status, data: response?.data, error: response?.error?.code }
  }
  const expectStatus = (result, value) => {
    assert.equal(result.status, value, 'HTTP ' + result.status + ' ' + (result.error || ''))
    return result.data
  }
  const { User } = authModels(database)
  async function account(name, role = 'player') {
    const email = name + '@example.test'
    const created = expectStatus(await call('/auth/register', { method: 'POST', body: { fullName: 'Verification ' + name, email, password } }), 201).user
    if (role !== 'player') await User.updateOne({ _id: created.id }, { role })
    const { accessToken } = expectStatus(await call('/auth/login', { method: 'POST', body: { email, password } }), 200)
    return { id: created.id, token: accessToken }
  }

  stage = 'Cloudinary authenticated upload and replacement'
  const owner = await account('owner', 'organizer')
  const players = [await account('player-one'), await account('player-two'), await account('player-three')]
  const endpoint = '/users/' + players[0].id + '/avatar'
  for (let index = 0; index < 2; index++) {
    const uploaded = expectStatus(await call(endpoint, { method: 'PUT', token: players[0].token, raw: pixel }), 200)
    const saved = await User.findById(players[0].id).lean()
    const image = saved.avatarMedia
    assert.equal(image.provider, 'cloudinary')
    assert.equal(image.secureUrl, uploaded.url)
    assert.match(image.publicId, /^tournapro\//)
    assets.set(image.publicId, image)
    const response = await fetch(image.secureUrl, { signal: AbortSignal.timeout(20000) })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type') || '', /^image\//)
    await response.arrayBuffer()
  }
  assert.equal(assets.size, 2)
  const [first] = assets.values()
  let missing = false
  try { await cloudinary.api.resource(first.publicId, { resource_type: 'image', type: first.deliveryType }) }
  catch (error) { missing = error.http_code === 404 || error.error?.http_code === 404 }
  assert.equal(missing, true, 'Replaced Cloudinary asset should be deleted.')
  console.log('Cloudinary: authenticated backend upload, stored secure URL/public ID, retrieval, replacement and old asset deletion verified.')

  stage = 'Atlas transactional registration and scoring'
  const now = Date.now()
  const date = offset => new Date(now + offset).toISOString()
  const draft = expectStatus(await call('/tournaments', { method: 'POST', token: owner.token, body: {
    name: 'Isolated verification cup', slug: 'verify-cup', sport: 'Esports', entryType: 'individual',
    description: 'Isolated verification data', format: 'round_robin', visibility: 'public', capacity: 2,
    opens: date(-3600000), closes: date(3600000), start: date(7200000), end: date(86400000),
    location: 'Online', venue: 'Test room', timezone: 'UTC', config: { title: 'Example', platform: 'PC', region: 'Test', bestOf: 1 },
  } }), 201)
  const eventPath = '/tournaments/' + draft._id
  expectStatus(await call(eventPath + '/publish', { method: 'POST', token: owner.token, body: {} }), 200)
  const results = await Promise.all(players.map(player => call(eventPath + '/registrations', { method: 'POST', token: player.token, body: {} })))
  assert.deepEqual(results.map(item => item.status).sort(), [201,201,409])
  const accepted = results.filter(item => item.status === 201).map(item => item.data)
  for (const entry of accepted) expectStatus(await call('/registrations/' + entry._id + '/decision', { method: 'PATCH', token: owner.token, body: { status: 'approved' } }), 200)
  expectStatus(await call(eventPath + '/status', { method: 'PATCH', token: owner.token, body: { status: 'registration_closed' } }), 200)
  expectStatus(await call(eventPath + '/fixtures/generate', { method: 'POST', token: owner.token, body: {} }), 201)
  const { items } = expectStatus(await call(eventPath + '/fixtures'), 200)
  assert.equal(items.length, 1)
  const matchPath = '/matches/' + items[0]._id + '/actions'
  expectStatus(await call(matchPath, { method: 'POST', token: owner.token, body: { action: 'start' } }), 200)
  expectStatus(await call(matchPath, { method: 'POST', token: owner.token, body: { action: 'complete', score: { maps: [{ name: 'Demo', rounds: [13, 5], finished: true }] } } }), 200)
  const standings = expectStatus(await call(eventPath + '/standings'), 200)
  assert.equal(standings.items[0].points, 3)
  assert.equal(standings.items[0].won, 1)
  console.log('Atlas: competing registration capacity, approvals, fixture generation, match completion and persisted standings verified.')

  stage = 'isolated report and audit'
  const admin = await account('admin', 'admin')
  const report = expectStatus(await call('/reports', { method: 'POST', token: players[0].token, body: {
    targetType: 'tournament', targetId: draft._id, category: 'other', description: 'Isolated report',
  } }), 201)
  expectStatus(await call('/admin/reports/' + report._id, { method: 'PATCH', token: admin.token, body: { status: 'resolved', note: 'Isolated review' } }), 200)
  const audit = expectStatus(await call('/admin/audit?targetId=' + report._id, { token: admin.token }), 200)
  assert.equal(audit.items[0].action, 'report.changed')
  console.log('Atlas: report resolution and persisted audit verified.')

  stage = 'administrator role changes and tournament/team moderation'
  expectStatus(await call('/admin/users/' + players[1].id, {
    method: 'PATCH', token: admin.token, body: { role: 'team_manager', reason: 'Isolated role test' },
  }), 200)
  assert.equal((await call('/auth/me', { token: players[1].token })).status, 401)
  const member = expectStatus(await call('/auth/login', {
    method: 'POST', body: { email: 'player-two@example.test', password },
  }), 200)
  const team = expectStatus(await call('/teams', {
    method: 'POST', token: member.accessToken, body: { name: 'Isolated team', sport: 'Cricket' },
  }), 201)
  expectStatus(await call('/admin/teams/' + team._id + '/moderation', {
    method: 'PATCH', token: admin.token, body: { action: 'suspend', reason: 'Isolated team moderation' },
  }), 200)
  assert.equal((await call('/teams/' + team._id)).status, 404)
  expectStatus(await call('/admin/teams/' + team._id + '/moderation', {
    method: 'PATCH', token: admin.token, body: { action: 'restore', reason: 'Isolated team restoration' },
  }), 200)
  expectStatus(await call('/admin/tournaments/' + draft._id + '/moderation', {
    method: 'PATCH', token: admin.token, body: { action: 'suspend', reason: 'Isolated tournament moderation' },
  }), 200)
  assert.equal((await call(eventPath)).status, 404)
  expectStatus(await call('/admin/tournaments/' + draft._id + '/moderation', {
    method: 'PATCH', token: admin.token, body: { action: 'approve', reason: 'Isolated tournament restoration' },
  }), 200)
  console.log('Atlas: audited role change, token revocation, team and tournament moderation verified.')

  stage = 'Cloudinary team logo and protected tournament banner'
  const logoPath = '/teams/' + team._id + '/logo'
  expectStatus(await call(logoPath, { method: 'PUT', token: member.accessToken, raw: pixel }), 200)
  const logo = await database.models.Team.findById(team._id).lean()
  assets.set(logo.logoMedia.publicId, logo.logoMedia)
  const logoReply = await fetch(url + logoPath, { signal: AbortSignal.timeout(20000) })
  assert.equal(logoReply.status, 200)
  await logoReply.arrayBuffer()
  const privateDraft = expectStatus(await call('/tournaments', {
    method: 'POST', token: owner.token, body: {
      name: 'Isolated private verification', slug: 'private-verify', sport: 'Esports', entryType: 'individual',
      description: 'Isolated verification data', format: 'round_robin', visibility: 'private', capacity: 2,
      opens: date(-3600000), closes: date(3600000), start: date(7200000), end: date(86400000),
      location: 'Online', venue: 'Test room', timezone: 'UTC', config: { title: 'Example', platform: 'PC', region: 'Test', bestOf: 1 },
    },
  }), 201)
  const bannerPath = '/tournaments/' + privateDraft._id + '/banner'
  expectStatus(await call(bannerPath, { method: 'PUT', token: owner.token, raw: pixel }), 200)
  const banner = await database.models.Tournament.findById(privateDraft._id).lean()
  assets.set(banner.bannerMedia.publicId, banner.bannerMedia)
  assert.equal(banner.bannerMedia.deliveryType, 'authenticated')
  assert.equal((await call(bannerPath)).status, 404)
  const bannerReply = await fetch(url + bannerPath, { headers: { Authorization: 'Bearer ' + owner.token }, signal: AbortSignal.timeout(20000) })
  assert.equal(bannerReply.status, 200)
  assert.match(bannerReply.headers.get('content-type') || '', /^image\//)
  await bannerReply.arrayBuffer()
  console.log('Cloudinary: team logo and private tournament banner uploads, stored IDs, retrieval and access restriction verified.')
} catch (error) {
  // Avoid reporting SDK or connection messages that may contain credentials.
  console.error(stage + ' failed: ' + error.name + (typeof error.code === 'number' ? ' code ' + error.code : '') + (error.name === 'AssertionError' ? ' (' + error.message.split('\n')[0] + ')' : ''))
  process.exitCode = 1
} finally {
  for (const image of assets.values()) {
    try { await storage.remove(image) }
    catch { console.error('Cleanup of an isolated test asset failed.'); process.exitCode = 1 }
  }
  if (running) await running.close()
  else await database?.destroy().catch(() => {})
}
