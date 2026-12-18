import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeFromSeed, codeHash, newCode, createAccessCodes, hasCodeAccess } from '../src/competition/access-codes.js'

const secret = 'isolated-test-key-with-sufficient-entropy'

test('code derivation preserves four digits and leading zero, with keyed lookup', () => {
  let seed, code
  for (let i = 0; i < 1000; i++) {
    seed = 'test-seed-' + i
    code = codeFromSeed(secret, seed)
    assert.match(code, /^\d{4}$/)
    if (code.startsWith('0')) break
  }
  assert.ok(code.startsWith('0'))
  const record = newCode(secret, seed)
  assert.equal(record.hash, codeHash(secret, code))
  assert.equal(record.hash.length, 64)
  assert.equal(codeFromSeed(secret, record.seed), code)
  assert.notEqual(record.hash, codeHash('different-secret', code))
})

test('unique-code collisions retry the complete transaction', async () => {
  let attempts = 0
  const database = { async transaction(work) { if (++attempts < 3) throw Object.assign(new Error('duplicate'), { code: 11000, keyPattern: { hash: 1 } }); return work({}) } }
  const service = createAccessCodes({ models: {}, database, secret, authenticate: (_req, _res, next) => next() })
  assert.equal(await service.retry(() => 'reserved'), 'reserved')
  assert.equal(attempts, 3)
})

test('code access requires Google session, active tournament, and current generation', async () => {
  const event = { _id: 'event', status: 'ongoing' }
  const code = { generation: 'new' }
  const models = { TournamentCode: { findOne: () => ({ select: () => ({ session: () => ({ lean: async () => code }) }) }) },
    TournamentAccess: { exists: filter => ({ session: async () => filter.generation === 'new' && filter.user === 'player' }) } }
  const user = { _id: 'player', authMethod: 'google' }
  assert.equal(await hasCodeAccess(models, event, user), true)
  assert.equal(await hasCodeAccess(models, event, { ...user, authMethod: 'password' }), false)
  assert.equal(await hasCodeAccess(models, { ...event, status: 'suspended' }, user), false)
  code.generation = 'revoked-generation'
  assert.equal(await hasCodeAccess(models, event, user), false)
})
