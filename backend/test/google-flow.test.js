import { once } from 'node:events'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'
import { createAuth } from '../src/auth.js'
import { memoryAuthStore } from './memory-store.js'

test('Google flow exchanges a signed proof in the request without a cross-site cookie', async t => {
  const store = memoryAuthStore()
  const google = {
    start: () => ({ url: 'https://accounts.example.test', proof: 'signed-proof' }),
    verify: async ({ proof, state }) => {
      assert.equal(proof, 'signed-proof')
      assert.equal(state, 'state-value')
      return { claims: { sub: 'test-google', email: 'player@example.test', email_verified: true, name: 'Player Example' }, role: 'player' }
    },
  }
  const auth = await createAuth({ config: { secret: 'test-secret-at-least-32-bytes-long', bcryptRounds: 4, expiresIn: 60 }, store, google })
  const app = createApp({ config: { origin: 'https://frontend.example.test' }, databaseReady: () => true, log: () => {}, mountRoutes(api) { api.use('/auth', auth.router) } })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/auth/google'
  const start = await fetch(base + '/start', { headers: { Origin: 'https://frontend.example.test' } })
  assert.equal(start.headers.get('set-cookie'), null)
  assert.equal((await start.json()).data.proof, 'signed-proof')
  const complete = body => fetch(base + '/complete', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://frontend.example.test' }, body: JSON.stringify(body) })
  assert.equal((await complete({ code: 'code', state: 'state-value' })).status, 400)
  assert.equal((await complete({ code: 'code', state: 'state-value', proof: 'signed-proof' })).status, 200)
})
