import { Server } from 'socket.io'
import { id } from '../competition/validation.js'
import { canManageTournament, isPublicTournament } from '../competition/tournaments.js'
import { visibleEvent } from '../matches/fixtures.js'
import { hasCodeAccess } from '../competition/access-codes.js'

const tournamentRoom = value => 'tournament:' + value
const matchRoom = value => 'match:' + value
const userRoom = value => 'user:' + value

export function attachRealtime(server, { origin, verifyToken, models, log = () => {} }) {
  const io = new Server(server, {
    cors: { origin },
    allowRequest: (req, done) => done(null, !req.headers.origin || req.headers.origin === origin),
    maxHttpBufferSize: 8192,
    transports: ['websocket', 'polling'],
  })
  const credentials = new WeakMap()

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token
      const auth = await verifyToken(token)
      credentials.set(socket, token)
      socket.data.userId = String(auth.user._id)
      socket.data.expiresAt = auth.expiresAt
      next()
    } catch {
      next(new Error('AUTH_REQUIRED'))
    }
  })

  io.on('connection', socket => {
    socket.join(userRoom(socket.data.userId))
    const expires = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expiresAt - Date.now()))
    expires.unref()
    socket.once('disconnect', () => clearTimeout(expires))
    let windowStart = Date.now(), count = 0

    for (const scope of ['tournament', 'match']) {
      const room = scope === 'tournament' ? tournamentRoom : matchRoom
      socket.on(scope + ':leave', async (payload, ack) => {
        if (typeof ack !== 'function') return
        try {
          await socket.leave(room(id(payload?.id)))
          ack({ ok: true })
        } catch { ack({ ok: false, code: 'INVALID_ID' }) }
      })
      socket.on(scope + ':join', async (payload, ack) => {
        if (typeof ack !== 'function') return
        if (Date.now() - windowStart >= 60_000) { windowStart = Date.now(); count = 0 }
        if (++count > 24) return ack({ ok: false, code: 'RATE_LIMITED' })
        let target
        try { target = id(payload?.id) }
        catch { return ack({ ok: false, code: 'INVALID_ID' }) }
        try {
          const auth = await verifyToken(credentials.get(socket))
          const match = scope === 'match' ? await models.Match.findById(target).lean() : null
          if (scope === 'match' && !match) return ack({ ok: false, code: 'NOT_FOUND' })
          await visibleEvent(models, match ? match.tournament : target, auth.user)
          if (!socket.connected) return
          if (!socket.rooms.has(room(target)) && socket.rooms.size >= 26) return ack({ ok: false, code: 'ROOM_LIMIT' })
          await socket.join(room(target))
          ack({ ok: true })
        } catch {
          ack({ ok: false, code: 'NOT_AVAILABLE' })
        }
      })
    }
  })

  async function publish(update) {
    if (!update) return
    try {
      const { recipients = [], ...payload } = update
      const event = await models.Tournament.findById(update.tournament).lean()
      if (!event) return
      const registrationEvent = update.type === 'registration.changed'
      const destination = [tournamentRoom(update.tournament), ...(update.match ? [matchRoom(update.match)] : [])]
      const personal = new Set(recipients.map(String))
      const rooms = [...(!registrationEvent ? destination : []), ...recipients.map(userRoom)]
      if (!rooms.length) return
      const match = update.match ? await models.Match.findById(update.match).lean() : null
      const subscribers = await io.in(rooms).fetchSockets()
      await Promise.all(subscribers.map(async member => {
        const socket = io.sockets.sockets.get(member.id)
        if (!socket) return
        let user
        try { ({ user } = await verifyToken(credentials.get(socket))) }
        catch { socket.disconnect(true); return }
        if (personal.has(String(user._id))) socket.emit('notification:new', payload)
        if (registrationEvent || !destination.some(room => socket.rooms.has(room))) return
        if (!isPublicTournament(event) && !canManageTournament(user, event) && !await hasCodeAccess(models, event, user)) {
          for (const room of destination) await socket.leave(room)
          return
        }
        if (update.type.startsWith('match.') && match) {
          const data = { ...payload, status: match.status, score: match.score, winner: match.winner, outcome: match.outcome }
          if (['match.score', 'match.complete'].includes(update.type)) socket.emit('match:score', data)
          if (update.type !== 'match.score') socket.emit('match:status', data)
          if (update.type === 'match.complete' || update.type === 'match.cancel') {
            if (match.stage !== 'knockout') socket.emit('standings:updated', payload)
            socket.emit('fixtures:updated', payload)
          }
        } else if (update.type.startsWith('fixture')) {
          socket.emit('fixtures:updated', payload)
        } else if (update.type === 'tournament.updated') {
          socket.emit('tournament:updated', payload)
        } else if (update.type === 'announcement.published') {
          socket.emit('tournament:announcement', payload)
        }
      }))
    } catch (error) {
      log({ event: 'realtime_delivery_failed', type: error.name })
    }
  }
  return { io, publish, close: () => io.close() }
}
