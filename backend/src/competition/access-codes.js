import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { ApiError, respond } from '../http.js'
import { id, object, uid, missing, forbidden, conflict } from './validation.js'

export const activeCodeStatuses = ['upcoming', 'registration_open', 'registration_closed', 'ongoing']
const invalidCode = () => new ApiError(404, 'CODE_UNAVAILABLE', 'This tournament code is invalid or unavailable.')
const digest = (secret, purpose, value) => createHmac('sha256', secret).update(purpose + ':' + value).digest('hex')

export function codeFromSeed(secret, seed) {
  // Rejection sampling avoids modulo bias while preserving the same code for an organizer.
  for (let counter = 0; ; counter++) {
    const value = Number.parseInt(digest(secret, 'derive', seed + ':' + counter).slice(0, 8), 16)
    if (value < 4294960000) return String(value % 10000).padStart(4, '0')
  }
}
export const codeHash = (secret, code) => digest(secret, 'lookup', code)
export function newCode(secret, seed = randomBytes(32).toString('hex')) {
  return { seed, hash: codeHash(secret, codeFromSeed(secret, seed)), generation: randomUUID(), generatedAt: new Date(), status: 'active' }
}

const { Schema } = mongoose
const codeSchema = new Schema({
  _id: { type: Schema.Types.ObjectId, ref: 'Tournament' },
  seed: { type: String, select: false }, hash: { type: String, select: false }, previousHash: { type: String, select: false },
  generation: { type: String, select: false }, generatedAt: Date,
  status: { type: String, enum: ['active', 'revoked'], required: true },
  revision: { type: Number, default: 0 },
}, { timestamps: true })
codeSchema.index({ hash: 1 }, { unique: true, sparse: true })
const grantSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, tournament: { type: Schema.Types.ObjectId, ref: 'Tournament', required: true }, generation: { type: String, required: true } }, { timestamps: true })
grantSchema.index({ user: 1, tournament: 1 }, { unique: true })

export async function accessModels(connection) {
  const TournamentCode = connection.models.TournamentCode || connection.model('TournamentCode', codeSchema)
  const TournamentAccess = connection.models.TournamentAccess || connection.model('TournamentAccess', grantSchema)
  await Promise.all([TournamentCode.createIndexes(), TournamentAccess.createIndexes()])
  return { TournamentCode, TournamentAccess }
}

export const codeActive = event => Boolean(event && activeCodeStatuses.includes(event.status))
const manager = (user, event) => Boolean(user && (user.role === 'admin' || (user.role === 'organizer' && String(user._id) === String(event.owner))))
export async function hasCodeAccess(models, event, user, session) {
  if (user?.authMethod !== 'google' || !codeActive(event) || !models.TournamentCode || !models.TournamentAccess) return false
  const code = await models.TournamentCode.findOne({ _id: event._id, status: 'active' }).select('+generation').session(session || null).lean()
  return Boolean(code && await models.TournamentAccess.exists({ user: user._id, tournament: event._id, generation: code.generation }).session(session || null))
}

export function createAccessCodes({ models, database, secret, authenticate, changed = () => {} }) {
  const { Tournament, TournamentCode, TournamentAccess, AuditLog } = models
  const router = Router()
  const secretKey = digest(secret, 'tournament-code-key', 'v1')
  const limited = (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many code attempts. Try again in 15 minutes.'))
  const ipLimit = rateLimit({ windowMs: 900000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, handler: limited })
  const userLimit = rateLimit({ windowMs: 900000, limit: 5, keyGenerator: req => uid(req), standardHeaders: 'draft-8', legacyHeaders: false, handler: limited })
  const googleOnly = (req, _res, next) => req.auth.method === 'google' ? next() : next(new ApiError(403, 'GOOGLE_REQUIRED', 'Sign in with Google to redeem tournament codes.'))
  const audit = (event, actor, action, session) => AuditLog.create([{ actor, target: event._id, targetType: 'tournament', action }], { session })
  async function retry(work) {
    for (let attempt = 0; attempt < 30; attempt++) {
      try { return await database.transaction(work) }
      catch (error) { if (error.code !== 11000 || !error.keyPattern?.hash) throw error }
    }
    throw new ApiError(503, 'CODE_CAPACITY', 'Could not reserve a tournament code. Try again later.')
  }
  async function generate(event, actor, session, regenerate = false) {
    const existing = await TournamentCode.findById(event._id).select('+hash +previousHash').session(session).lean()
    if (existing && !regenerate) return
    let fields = newCode(secretKey)
    while (fields.hash === existing?.hash || fields.hash === existing?.previousHash) fields = newCode(secretKey)
    await TournamentCode.findOneAndUpdate({ _id: event._id }, { $set: fields, $inc: { revision: 1 } }, { upsert: true, session, runValidators: true })
    await audit(event, actor, existing ? 'tournament.code_regenerated' : 'tournament.code_generated', session)
  }
  async function revoke(event, actor, session) {
    const current = await TournamentCode.findOne({ _id: event._id, status: 'active' }).select('+hash').session(session).lean()
    if (!current) return false
    const update = await TournamentCode.updateOne({ _id: event._id, status: 'active' }, { $set: { status: 'revoked', previousHash: current.hash }, $unset: { hash: '', seed: '', generation: '' }, $inc: { revision: 1 } }, { session })
    if (!update.modifiedCount) return false
    await audit(event, actor, 'tournament.code_revoked', session)
    return true
  }
  async function governed(req, session) {
    const event = await Tournament.findById(id(req.params.tournamentId)).session(session || null).lean()
    if (!event) missing('Tournament')
    if (!manager(req.auth.user, event)) forbidden()
    return event
  }

  router.post('/tournament-access/redeem', authenticate, googleOnly, ipLimit, userLimit, async (req, res) => {
    const { code } = object(req.body, ['code'])
    if (typeof code !== 'string' || !/^\d{4}$/.test(code)) throw invalidCode()
    const result = await database.transaction(async session => {
      const record = await TournamentCode.findOneAndUpdate({ hash: codeHash(secretKey, code), status: 'active' }, { $inc: { revision: 1 } }, { session, returnDocument: 'after' }).select('+generation').lean()
      if (!record) throw invalidCode()
      const event = await Tournament.findById(record._id).session(session).lean()
      if (!codeActive(event)) throw invalidCode()
      await TournamentAccess.updateOne({ user: uid(req), tournament: event._id }, { $set: { generation: record.generation } }, { upsert: true, session })
      return { id: String(event._id), slug: event.slug, name: event.name, sport: event.sport, format: event.format, owner: event.owner }
    })
    respond(res, result)
  })
  router.get('/tournament-access/mine', authenticate, googleOnly, async (req, res) => {
    const grants = await TournamentAccess.find({ user: uid(req) }).limit(500).lean()
    const ids = grants.map(item => item.tournament)
    const events = await Tournament.find({ _id: { $in: ids }, status: { $in: activeCodeStatuses } }, 'name slug sport format owner').lean()
    const codes = await TournamentCode.find({ _id: { $in: ids }, status: 'active' }).select('+generation').lean()
    const generations = new Map(codes.map(code => [String(code._id), code.generation]))
    const granted = new Map(grants.map(grant => [String(grant.tournament), grant.generation]))
    respond(res, { items: events.filter(event => generations.has(String(event._id)) && generations.get(String(event._id)) === granted.get(String(event._id))) })
  })
  router.get('/tournaments/:tournamentId/access-code', authenticate, async (req, res) => {
    const event = await governed(req)
    const record = await TournamentCode.findById(event._id).select('+seed').lean()
    res.set('Cache-Control', 'no-store')
    respond(res, { status: record?.status || 'unissued', generatedAt: record?.generatedAt, code: record?.status === 'active' && codeActive(event) ? codeFromSeed(secretKey, record.seed) : null })
  })
  router.post('/tournaments/:tournamentId/access-code', authenticate, async (req, res) => {
    const { action } = object(req.body, ['action'])
    if (!['revoke', 'regenerate'].includes(action)) throw new ApiError(400, 'INVALID_INPUT', 'Choose revoke or regenerate.')
    const event = await retry(async session => {
      const event = await governed(req, session)
      if (action === 'regenerate') {
        if (!codeActive(event)) conflict('Publish an active tournament before generating its code.')
        await generate(event, uid(req), session, true)
      } else {
        if (!await revoke(event, uid(req), session)) conflict('No active code to revoke.')
      }
      return event
    })
    await changed({ type: 'tournament.updated', tournament: String(event._id), status: event.status })
    respond(res, { status: action === 'revoke' ? 'revoked' : 'active' })
  })
  async function backfill() {
    for await (const event of Tournament.find({ status: { $in: activeCodeStatuses } }, 'owner').lean().cursor()) {
      if (!await TournamentCode.exists({ _id: event._id })) await retry(session => generate(event, event.owner, session))
    }
  }
  return { router, generate, revoke, retry, backfill }
}
