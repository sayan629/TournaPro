import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readConfig } from '../src/config.js'
import { openDatabase } from '../src/database.js'
import { startServer } from '../src/startup.js'

test('starts an HTTP server, reports database readiness and closes cleanly', async t => {
  const database = Object.assign(new EventEmitter(), { readyState: 1, close: async () => { database.closed = true } })
  const records = []
  const running = await startServer({ ...readConfig({}), port: 0 }, {
    connect: async () => database,
    routes: async () => api => api.get('/test-database-failure', () => {
      throw Object.assign(new Error('connection details must stay private'), { name: 'MongooseServerSelectionError' })
    }),
    log: entry => records.push(entry),
  })
  t.after(async () => { if (!database.closed) await running.close() })
  const base = 'http://127.0.0.1:' + running.server.address().port
  const info = await fetch(base + '/api/v1')
  assert.equal((await info.json()).data.version, 'v1')
  assert.equal(info.headers.get('x-content-type-options'), 'nosniff')
  const health = await fetch(base + '/api/v1/health?token=do-not-log', { headers: { Origin: 'http://localhost:5173' } })
  assert.equal(health.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  assert.equal((await health.json()).data.database, 'connected')
  database.readyState = 0
  assert.equal((await fetch(base + '/api/v1/health')).status, 503)
  const failure = await fetch(base + '/api/v1/test-database-failure')
  assert.equal(failure.status, 503)
  assert.equal((await failure.json()).error.message, 'Database unavailable.')
  const missing = await fetch(base + '/api/v1/missing')
  assert.equal((await missing.json()).error.code, 'NOT_FOUND')
  assert.doesNotMatch(JSON.stringify(records), /do-not-log|connection details/)
  await running.close()
  assert.equal(database.closed, true)
})

test('Mongo connection waits for readiness and destroys a failed connection', async () => {
  const uri = 'mongodb://127.0.0.1:27017/test'
  const connection = { asPromise: async () => connection }
  assert.equal(await openDatabase(uri, (actual, options) => {
    assert.equal(actual, uri)
    assert.equal(options.bufferCommands, false)
    return connection
  }), connection)
  let destroyed = false
  const failed = { asPromise: async () => { throw new Error('offline') }, destroy: async () => { destroyed = true } }
  await assert.rejects(openDatabase(uri, () => failed), /offline/)
  assert.equal(destroyed, true)
})

test('production requires a configured MongoDB URI and an HTTPS frontend origin', () => {
  assert.throws(() => readConfig({ NODE_ENV: 'production' }), /MONGODB_URI/)
  assert.throws(() => readConfig({ NODE_ENV: 'production', MONGODB_URI: 'mongodb://127.0.0.1/test', CLIENT_URL: 'http://example.test' }), /CLIENT_URL/)
})

test('unexpected browser origins are denied before API routes', async t => {
  const database = Object.assign(new EventEmitter(), { readyState: 1, close: async () => {} })
  const running = await startServer({ ...readConfig({}), port: 0 }, {
    connect: async () => database, routes: async () => undefined, log: () => {},
  })
  t.after(() => running.close())
  const response = await fetch('http://127.0.0.1:' + running.server.address().port + '/api/v1', {
    headers: { Origin: 'https://untrusted.example.test' },
  })
  assert.equal(response.status, 403)
  assert.equal((await response.json()).error.code, 'ORIGIN_FORBIDDEN')
})

test('trusted reverse proxy is opt-in and restricted to a loopback listener', async t => {
  assert.equal(readConfig({}).trustProxyLoopback, false)
  assert.throws(() => readConfig({ TRUST_PROXY_LOOPBACK: 'true', HOST: '0.0.0.0' }), /loopback-only/)
  const database = Object.assign(new EventEmitter(), { readyState: 1, close: async () => {} })
  const running = await startServer({ ...readConfig({ TRUST_PROXY_LOOPBACK: 'true' }), port: 0 }, {
    connect: async () => database,
    routes: async () => api => api.get('/test-ip', (req, res) => res.json({ ip: req.ip })),
    log: () => {},
  })
  t.after(() => running.close())
  const response = await fetch('http://127.0.0.1:' + running.server.address().port + '/api/v1/test-ip', {
    headers: { 'X-Forwarded-For': '198.51.100.10' },
  })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).ip, '198.51.100.10')
})
