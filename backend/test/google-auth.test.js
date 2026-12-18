import { test } from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { googleAccount, googleProvider } from '../src/google-auth.js'
import { memoryAuthStore } from './memory-store.js'

const claims = { sub: 'google-user-1', email: 'player@example.test', email_verified: true, name: 'Google Player', picture: 'https://example.test/avatar.png' }

test('Google registration and returning sign-in preserve role and identity', async () => {
  const store = memoryAuthStore()
  const user = await googleAccount(store, claims)
  assert.equal(user.role, 'player')
  assert.equal(user.emailVerified, true)
  user.role = 'organizer'
  assert.equal((await googleAccount(store, claims))._id, user._id)
  assert.equal((await googleAccount(store, claims)).role, 'organizer')
  assert.equal(store.users.size, 1)
  await assert.rejects(googleAccount(store, { ...claims, email_verified: false }), /could not be verified/)
})

test('Google registration permits public roles without changing existing accounts or granting admin', async () => {
  for (const role of ['team_manager', 'organizer', 'admin']) {
    const store = memoryAuthStore()
    const user = await googleAccount(store, claims, undefined, role)
    assert.equal(user.role, role === 'admin' ? 'player' : role)
    assert.equal((await googleAccount(store, claims, undefined, 'player')).role, user.role)
  }
  const provider = googleProvider({ secret: 'temporary-test-secret-that-is-at-least-32-bytes', google: { clientId: 'test-client', clientSecret: 'test-secret' } }, 'http://localhost:5173')
  const flow = provider.start('organizer')
  assert.equal(jwt.decode(flow.proof).role, 'organizer')
  assert.throws(() => provider.start('admin'), /valid account type/)
})

test('existing privileged account requires its own authenticated session to link', async () => {
  const store = memoryAuthStore()
  const legacy = await store.createUser({ email: claims.email, fullName: 'Existing Admin' })
  legacy.role = 'admin'
  await assert.rejects(googleAccount(store, claims), /existing TournaPro account/)
  const linked = await googleAccount(store, claims, legacy)
  assert.equal(linked._id, legacy._id)
  assert.equal(linked.role, 'admin')
  assert.equal((await googleAccount(store, claims)).role, 'admin')
  await assert.rejects(googleAccount(store, { ...claims, sub: 'other-google' }, legacy), /cannot be linked/)
})

test('Google OAuth flow rejects tampered proof and mismatched state before token exchange', async () => {
  const provider = googleProvider({ secret: 'temporary-test-secret-that-is-at-least-32-bytes', google: { clientId: 'test-client', clientSecret: 'test-secret' } }, 'http://localhost:5173')
  const flow = provider.start()
  const url = new URL(flow.url)
  assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:5173/auth/google/callback')
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
  assert.ok(url.searchParams.get('nonce'))
  await assert.rejects(provider.verify({ code: 'test-code', state: 'wrong-state', proof: flow.proof }), /could not be verified/)
  await assert.rejects(provider.verify({ code: 'test-code', state: url.searchParams.get('state'), proof: 'invalid-token' }), /could not be verified/)
  const expired = jwt.sign({ state: 'expired', verifier: 'test', nonce: 'test' }, 'temporary-test-secret-that-is-at-least-32-bytes', { audience: 'tournapro-google-flow', expiresIn: -1 })
  await assert.rejects(provider.verify({ code: 'test-code', state: 'expired', proof: expired }), /could not be verified/)
})

test('returning Google users recover missing or refreshed Google photos without replacing uploads', async () => {
  const store = memoryAuthStore()
  const user = await googleAccount(store, { ...claims, picture: undefined })
  assert.equal(user.avatarUrl, null)
  const first = 'https://lh3.googleusercontent.com/a/photo-one'
  const second = 'https://lh3.googleusercontent.com/a/photo-two'
  assert.equal((await googleAccount(store, { ...claims, picture: first })).avatarUrl, first)
  assert.equal((await googleAccount(store, { ...claims, picture: second })).avatarUrl, second)
  user.avatarUrl = 'https://res.cloudinary.com/example/image/upload/avatar.png'
  user.avatarMedia = { publicId: 'uploaded' }
  assert.equal((await googleAccount(store, { ...claims, picture: first })).avatarUrl, user.avatarUrl)
  assert.match(user.avatarUrl, /cloudinary/)
})
