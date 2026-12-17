import express from 'express'
import { respond } from '../http.js'
import { forbidden, id, fail, missing, optionalAuth } from './validation.js'
import { canManageTournament, isPublicTournament } from './tournaments.js'
import { teamPermission } from './teams.js'
import { maxImageBytes } from './media-store.js'

export function createMediaRoutes({ models, database, authenticate, storage }) {
  const router = express.Router()
  const entries = [
    ['/teams/:resourceId/logo', models.Team, 'logoKey', { active: true },
      async (user, resource, session) => Boolean(await teamPermission(models, user, resource, session)), () => true],
    ['/tournaments/:resourceId/banner', models.Tournament, 'bannerKey', { status: { $ne: 'archived' } },
      async (user, resource) => canManageTournament(user, resource), isPublicTournament],
  ]
  for (const [route, Model, field, filter, canEdit, isPublic] of entries) {
    router.get(route, optionalAuth(authenticate), async (req, res) => {
      if (!storage) missing('Image')
      const resource = await Model.findOne({ _id: id(req.params.resourceId), ...filter }).lean()
      if (!resource?.[field] || (!isPublic(resource) && (!req.auth || !await canEdit(req.auth.user, resource)))) missing('Image')
      const bytes = await storage.read(resource[field])
      res.set('Cache-Control', 'no-store').type('png').send(bytes)
    })

    router.put(route, authenticate, express.raw({ type: 'image/png', limit: maxImageBytes }), async (req, res) => {
      if (!storage) fail(503, 'STORAGE_UNAVAILABLE', 'Image storage is not configured.')
      if (!req.is('image/png')) fail(415, 'PNG_REQUIRED', 'Use image/png for the request body.')
      const resourceId = id(req.params.resourceId)
      const resource = await Model.findOne({ _id: resourceId, ...filter }).lean()
      if (!resource) missing('Resource')
      if (!await canEdit(req.auth.user, resource)) forbidden()
      const key = await storage.put(req.body)
      let previous
      // Keep a file on an ambiguous commit outcome. Deleting it could break a saved reference.
      await database.transaction(async session => {
        const locked = await Model.findOneAndUpdate({ _id: resourceId, ...filter }, { $set: { [field]: key } },
          { session, returnDocument: 'before' })
        if (!locked) missing('Resource')
        if (!await canEdit(req.auth.user, locked, session)) forbidden()
        previous = locked[field]
      }).catch(async error => {
        if (!error.hasErrorLabel?.('UnknownTransactionCommitResult')) await storage.remove(key).catch(() => {})
        throw error
      })
      await storage.remove(previous).catch(() => {})
      respond(res, { url: '/api/v1' + route.replace(':resourceId', resourceId) })
    })
  }
  return router
}
