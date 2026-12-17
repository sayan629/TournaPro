import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { io as connect } from 'socket.io-client'
import { attachRealtime } from '../src/realtime/sockets.js'
import { createTokens } from '../src/tokens.js'
import { memoryAuthStore } from './memory-store.js'

test('Socket.IO checks bearer sessions, room visibility, score delivery, and revocation', async t => {
  const store = memoryAuthStore()
  const tokens = createTokens({ secret: randomBytes(48).toString('hex'), expiresIn: 60 }, store)
  const organizer = await store.createUser({ email: 'owner@example.test', role: 'organizer' })
  const player = await store.createUser({ email: 'player@example.test' })
  const publicId = 'a'.repeat(24), privateId = 'b'.repeat(24), matchId = 'c'.repeat(24)
  const events = {
    [publicId]: { _id: publicId, owner: organizer._id, visibility: 'public', status: 'ongoing' },
    [privateId]: { _id: privateId, owner: organizer._id, visibility: 'private', status: 'ongoing' },
  }
  const match = { _id: matchId, tournament: publicId, status: 'live', score: { goals: [1,0] }, stage: 'league' }
  const models = {
    Tournament: { findById: value => ({ lean: async () => events[value] }) },
    Match: { findById: value => ({ lean: async () => value === matchId ? match : null }) },
  }
  const server = createServer()
  const origin = 'http://localhost:5173'
  const realtime = attachRealtime(server, { origin, verifyToken: tokens.verify, models })
  const clients = []
  t.after(async () => {
    for (const client of clients) client.disconnect()
    await realtime.close()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  function client(token, customOrigin = origin) {
    const socket = connect('http://127.0.0.1:' + server.address().port, {
      auth: { token }, extraHeaders: { Origin: customOrigin }, transports: ['websocket'],
      autoConnect: false, reconnection: false, timeout: 1000, forceNew: true,
    })
    clients.push(socket)
    return socket
  }
  const anonymous = client('invalid')
  const authError = once(anonymous, 'connect_error')
  anonymous.connect()
  assert.equal((await authError)[0].message, 'AUTH_REQUIRED')
  const ownerToken = await tokens.issue(organizer)
  const wrongOrigin = client(ownerToken, 'https://other.example.test')
  const originError = once(wrongOrigin, 'connect_error')
  wrongOrigin.connect()
  assert.ok((await originError)[0])

  const playerToken = await tokens.issue(player)
  const viewer = client(playerToken), moderator = client(ownerToken)
  const connected = [once(viewer, 'connect'), once(moderator, 'connect')]
  viewer.connect()
  moderator.connect()
  await Promise.all(connected)
  const join = (socket, room, value) => socket.timeout(1000).emitWithAck(room + ':join', { id: value })
  assert.deepEqual(await join(viewer, 'match', matchId), { ok: true })
  assert.deepEqual(await join(viewer, 'tournament', privateId), { ok: false, code: 'NOT_AVAILABLE' })
  assert.deepEqual(await join(moderator, 'tournament', privateId), { ok: true })
  const score = once(viewer, 'match:score')
  const notice = once(moderator, 'notification:new')
  await realtime.publish({ type: 'match.score', tournament: publicId, match: matchId, recipients: [organizer._id] })
  assert.deepEqual((await score)[0].score.goals, [1,0])
  assert.equal((await notice)[0].type, 'match.score')
  await assert.rejects(viewer.timeout(50).emitWithAck('score:publish', { id: matchId, goals: [9,0] }))
  assert.deepEqual(match.score.goals, [1,0])
  const verified = await tokens.verify(playerToken)
  await store.deleteSession(verified.sessionId, player._id)
  const disconnected = once(viewer, 'disconnect')
  await realtime.publish({ type: 'match.score', tournament: publicId, match: matchId })
  await disconnected
})
