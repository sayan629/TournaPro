import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { ApiError } from '../http.js'
import { respond } from '../http.js'
import { forbidden, id, fail, missing, optionalAuth, same } from './validation.js'
import { canManageTournament, isPublicTournament } from './tournaments.js'
import { teamPermission } from './teams.js'
import { maxImageBytes } from './media-store.js'
import { googleAvatarUrl, readGoogleAvatar } from './google-avatar.js'
import { hasCodeAccess } from './access-codes.js'

export function createMediaRoutes({ models, database, authenticate, storage }) {
  const router = express.Router()
  const uploadLimit = rateLimit({
    windowMs: 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many image uploads.')),
  })
  const entries = [
    ['/teams/:resourceId/logo', models.Team, 'logoKey', 'logoMedia', { active: true },
      async (user, resource, session) => Boolean(await teamPermission(models, user, resource, session)), () => true],
    ['/tournaments/:resourceId/banner', models.Tournament, 'bannerKey', 'bannerMedia', { status: { $ne: 'archived' } },
      async (user, resource) => canManageTournament(user, resource), isPublicTournament],
    ['/users/:resourceId/avatar', models.User, 'avatarKey', 'avatarMedia', { status: 'active' },
      async (user, resource) => same(user._id, resource._id), () => true],
  ]
  for (const [route, Model, legacyField, mediaField, filter, canEdit, isPublic] of entries) {
    const endpoint = id => '/api/v1' + route.replace(':resourceId', id)
    router.get(route, optionalAuth(authenticate), async (req, res) => {
      const resource = await Model.findOne({ _id: id(req.params.resourceId), ...filter }).lean()
      const image = resource?.[mediaField] || resource?.[legacyField]
      if (!image && mediaField === 'avatarMedia' && googleAvatarUrl(resource?.avatarUrl)) {
        const { type, bytes } = await readGoogleAvatar(resource.avatarUrl)
        return res.set('Cross-Origin-Resource-Policy', 'cross-origin').set('Cache-Control', 'public, max-age=300').type(type).send(bytes)
      }
      if (!storage) missing('Image')
      if (!image || (!isPublic(resource) && (!req.auth || (!await canEdit(req.auth.user, resource) && !(mediaField === 'bannerMedia' && await hasCodeAccess(models, resource, req.auth.user)))))) missing('Image')
      const content = await storage.read(image)
      if (isPublic(resource)) res.set('Cross-Origin-Resource-Policy', 'cross-origin')
      if (content.redirect) return res.set('Cache-Control', 'no-store').redirect(302, content.redirect)
      res.set('Cache-Control', 'no-store').type('png').send(content)
    })

    router.put(route, authenticate, uploadLimit, express.raw({ type: 'image/png', limit: maxImageBytes, inflate: false }), async (req, res) => {
      if (!storage || storage.canUpload === false) fail(503, 'STORAGE_UNAVAILABLE', 'Image storage is not configured.')
      if (!req.is('image/png')) fail(415, 'PNG_REQUIRED', 'Use image/png for the request body.')
      const resourceId = id(req.params.resourceId)
      const resource = await Model.findOne({ _id: resourceId, ...filter }).lean()
      if (!resource) missing('Resource')
      if (!await canEdit(req.auth.user, resource)) forbidden()
      // A draft may later become private. Keep tournament banners protected at the provider.
      const privateImage = mediaField === 'bannerMedia'
      const image = await storage.put(req.body, { privateImage })
      const hosted = typeof image !== 'string'
      const url = hosted && !privateImage ? image.secureUrl : endpoint(resourceId)
      let previous
      await database.transaction(async session => {
        const update = hosted ? { $set: { [mediaField]: image }, $unset: { [legacyField]: '' } } :
          { $set: { [legacyField]: image }, $unset: { [mediaField]: '' } }
        if (mediaField === 'avatarMedia') update.$set.avatarUrl = url
        const locked = await Model.findOneAndUpdate({ _id: resourceId, ...filter,
          ...(mediaField === 'bannerMedia' && { visibility: resource.visibility }) }, update,
        { session, returnDocument: 'before' })
        if (!locked) missing('Resource')
        if (!await canEdit(req.auth.user, locked, session)) forbidden()
        previous = locked[mediaField] || locked[legacyField]
        if (models.AuditLog) await models.AuditLog.create([{
          actor: req.auth.user._id, action: 'media.replaced', target: resourceId,
          targetType: mediaField === 'logoMedia' ? 'team' : mediaField === 'bannerMedia' ? 'tournament' : 'user',
          metadata: { category: mediaField, provider: hosted ? 'cloudinary' : 'local' },
        }], { session })
      }).catch(async error => {
        // An unknown commit result may already reference the new asset.
        if (!error.hasErrorLabel?.('UnknownTransactionCommitResult')) await storage.remove(image).catch(() => {})
        throw error
      })
      await storage.remove(previous).catch(() => {})
      respond(res, { url })
    })
  }
  return router
}
