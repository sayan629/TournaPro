import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avatarForUser, googleAvatarUrl, readGoogleAvatar } from '../src/competition/google-avatar.js'

test('Google avatars are served from the existing same-origin user image endpoint', () => {
  const url = 'https://lh3.googleusercontent.com/avatar=s96-c'
  assert.equal(avatarForUser({ _id: 'example', avatarUrl: url }), '/api/v1/users/example/avatar')
  assert.equal(avatarForUser({ _id: 'example', avatarUrl: 'https://res.cloudinary.com/example.png' }), 'https://res.cloudinary.com/example.png')
  for (const invalid of ['http://lh3.googleusercontent.com/photo', 'https://lh3.googleusercontent.com.evil.test/photo', 'https://lh3.googleusercontent.com:444/photo', 'https://user@lh3.googleusercontent.com/photo', 'https://127.0.0.1/photo']) assert.equal(googleAvatarUrl(invalid), null)
})

test('Google retrieval restricts redirects, MIME type and payload size', async () => {
  const url = 'https://lh3.googleusercontent.com/photo'
  const bytes = Buffer.from([255,216,255,217])
  const result = await readGoogleAvatar(url, async (requested, options) => {
    assert.equal(requested, url)
    assert.equal(options.redirect, 'error')
    return new Response(bytes, { headers: { 'content-type': 'image/jpeg' } })
  })
  assert.equal(result.type, 'image/jpeg')
  assert.deepEqual(result.bytes, bytes)
  await assert.rejects(readGoogleAvatar(url, async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })), /could not be retrieved/)
  await assert.rejects(readGoogleAvatar(url, async () => new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'content-length': '2000000' } })), /could not be retrieved/)
  await assert.rejects(readGoogleAvatar('https://example.test/photo', async () => assert.fail('Never fetch unapproved host')), /not found/)
})

test('public Google avatar responses can be embedded by the separate frontend origin', async t => {
  const { once } = await import('node:events')
  const { createApp } = await import('../src/app.js')
  const { createMediaRoutes } = await import('../src/competition/media.js')
  const originalFetch = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async () => new Response(Buffer.from([255,216,255,217]), { headers: { 'content-type': 'image/jpeg' } }))
  const user = { _id: '0123456789abcdef01234567', avatarUrl: 'https://lh3.googleusercontent.com/photo' }
  const models = { User: { findOne: () => ({ lean: async () => user }) }, Team: {}, Tournament: {} }
  const app = createApp({ config: { origin: 'https://frontend.example.test' }, databaseReady: () => true, log: () => {},
    mountRoutes(api) { api.use(createMediaRoutes({ models, authenticate: (_req, _res, next) => next() })) } })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const response = await originalFetch('http://127.0.0.1:' + server.address().port + '/api/v1/users/' + user._id + '/avatar')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin')
  assert.equal(response.headers.get('content-type'), 'image/jpeg')
})
