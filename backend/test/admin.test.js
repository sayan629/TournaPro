import assert from 'node:assert/strict'
import { test } from 'node:test'
import { once } from 'node:events'
import { createApp } from '../src/app.js'
import { createAdminRoutes, guardAdminChange, reportTransition, tournamentDecision } from '../src/admin/routes.js'

test('administrators cannot demote themselves or remove the last active admin', () => {
  const target = { _id: 'owner', role: 'admin', status: 'active' }
  assert.throws(() => guardAdminChange('owner', target, { role: 'player' }, 2), /own/)
  assert.throws(() => guardAdminChange('other', target, { status: 'inactive' }, 1), /retain/)
  assert.doesNotThrow(() => guardAdminChange('other', target, { role: 'player' }, 2))
})

test('moderation protects final tournaments and enforces report transitions', () => {
  assert.deepEqual(tournamentDecision({ status: 'ongoing' }, 'suspend'),
    { moderation: 'suspended', status: 'suspended', resumeStatus: 'ongoing' })
  assert.throws(() => tournamentDecision({ status: 'completed' }, 'cancel'), /final history/)
  assert.doesNotThrow(() => reportTransition('pending', 'under_review'))
  assert.throws(() => reportTransition('resolved', 'under_review'), /transition/)
})

test('admin endpoints require server-context admin role', async t => {
  const routes = createAdminRoutes({ database: {}, models: {}, authenticate(req, res, next) {
    if (!req.get('X-Test-Role')) return res.status(401).end()
    req.auth = { user: { _id: 'a'.repeat(24), role: req.get('X-Test-Role') } }
    next()
  } })
  const app = createApp({ config: {}, databaseReady: () => true, log: () => {}, mountRoutes: api => api.use(routes) })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/admin/overview'
  assert.equal((await fetch(url)).status, 401)
  assert.equal((await fetch(url, { headers: { 'X-Test-Role': 'organizer' } })).status, 403)
})
