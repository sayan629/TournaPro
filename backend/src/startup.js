import { once } from 'node:events'
import { createServer } from 'node:http'
import { rateLimit } from 'express-rate-limit'
import { ApiError, respond } from './http.js'
import { id, missing } from './competition/validation.js'
import { createApp } from './app.js'
import { readAuthConfig, readConfig } from './config.js'
import { startupDiagnostic } from './startup-diagnostics.js'
import { openDatabase } from './database.js'
import { createAuth } from './auth.js'
import { authModels, mongoAuthStore } from './auth-models.js'
import { teamModels } from './competition/team-models.js'
import { createTeamRoutes } from './competition/teams.js'
import { tournamentModel } from './competition/tournament-model.js'
import { createTournamentRoutes } from './competition/tournaments.js'
import { registrationModel } from './competition/registration-model.js'
import { createRegistrationRoutes } from './competition/registrations.js'
import { createMediaRoutes } from './competition/media.js'
import { avatarForUser } from './competition/google-avatar.js'
import { createLocalMedia } from './competition/media-store.js'
import { createCloudinaryMedia, mediaProvider } from './competition/cloudinary-media.js'
import { matchModels } from './matches/models.js'
import { createFixtureRoutes } from './matches/fixtures.js'
import { createMatchRoutes } from './matches/match-routes.js'
import { createStandingsRoutes, refreshStandings } from './matches/standings.js'
import { communicationModels } from './realtime/models.js'
import { createCommunicationRoutes, createNoticeWriter } from './realtime/notifications.js'
import { attachRealtime } from './realtime/sockets.js'
import { adminModels } from './admin/models.js'
import { createAdminRoutes } from './admin/routes.js'
import { accessModels, createAccessCodes } from './competition/access-codes.js'

async function createRoutes(database, config, { configureRealtime, changed }) {
  const models = { ...authModels(database), ...await teamModels(database), ...await matchModels(database), ...await communicationModels(database), ...await adminModels(database), ...await accessModels(database), Tournament: await tournamentModel(database), TournamentRegistration: await registrationModel(database) }
  const auth = await createAuth({ config: config.auth, origin: config.origin, store: await mongoAuthStore(database, models.AuditLog),
    removeAvatar: image => storage.remove(image),
    auditSecurity: async (userId, action) => {
      // Login/logout have already changed the session. An audit outage must not reverse a successful logout.
      try { await models.AuditLog.create({ actor: userId, target: userId, targetType: 'user', action }) }
      catch { console.error(JSON.stringify({ event: 'security_audit_write_failed', action })) }
    },
  })
  configureRealtime({ verifyToken: auth.verifyToken, models })
  const accessCodes = createAccessCodes({ models, database, secret: config.auth.codeSecret || config.auth.secret, authenticate: auth.authenticate, changed })
  await accessCodes.backfill()
  const notify = createNoticeWriter(models)
  const storage = mediaProvider({
    selected: config.mediaProvider === 'local' && !config.localMedia ? 'none' : config.mediaProvider,
    local: createLocalMedia('.local-media'),
    cloud: config.cloudinary ? createCloudinaryMedia(config.cloudinary) : undefined,
  })
  const limit = rateLimit({
    windowMs: 60_000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false,
    skip: req => ['GET', 'HEAD', 'OPTIONS'].includes(req.method),
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many changes. Try again later.')),
  })
  return api => {
    api.use(['/teams', '/tournaments', '/registrations', '/matches', '/notifications', '/admin', '/reports'], limit)
    api.use('/auth', auth.router)
    api.get('/users/:userId/profile', async (req, res) => {
      const user = await models.User.findOne({ _id: id(req.params.userId), status: 'active' }, 'fullName avatarUrl').lean()
      if (!user) missing('Player profile')
      respond(res, { id: String(user._id), fullName: user.fullName, avatarUrl: avatarForUser(user) })
    })
    api.use(accessCodes.router)
    api.use('/tournaments', createTournamentRoutes({ Tournament: models.Tournament, models, accessCodes, authenticate: auth.authenticate, database, notify, changed }))
    api.use('/teams', createTeamRoutes({ connection: database, models, authenticate: auth.authenticate }))
    api.use(createMatchRoutes({ database, models, authenticate: auth.authenticate, notify, changed, recalculate: refreshStandings }))
    api.use(createStandingsRoutes({ models, authenticate: auth.authenticate }))
    api.use(createFixtureRoutes({ database, models, authenticate: auth.authenticate, notify, changed, recalculate: refreshStandings }))
    api.use(createRegistrationRoutes({ connection: database, models, authenticate: auth.authenticate, notify, changed }))
    api.use(createCommunicationRoutes({ database, models, authenticate: auth.authenticate, notify, changed }))
    api.use(createAdminRoutes({ database, models, accessCodes, authenticate: auth.authenticate, notify, changed }))
    api.use(createMediaRoutes({ database, models, authenticate: auth.authenticate, storage }))
  }
}

export async function startServer(config, { connect = openDatabase, routes = createRoutes, log = entry => console.log(JSON.stringify(entry)) } = {}) {
  const database = await connect(config.mongoUri)
  database.on('error', error => log({ event: 'database_error', type: error.name }))
  try {
    let realtimeOptions, realtime
    const mountRoutes = await routes(database, config, {
      configureRealtime: options => { realtimeOptions = options },
      changed: update => realtime?.publish(update),
    })
    const app = createApp({ config, databaseReady: () => database.readyState === 1, mountRoutes, log })
    const server = createServer(app)
    if (realtimeOptions) realtime = attachRealtime(server, { ...realtimeOptions, origin: config.origin, log })
    server.listen(config.port, config.host)
    await once(server, 'listening')
    return {
      server,
      async close() {
        try {
          if (realtime) await realtime.close()
          else await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
        } finally {
          await database.close()
        }
      },
    }
  } catch (error) {
    await database.close()
    throw error
  }
}

export async function main() {
  let stage = 'configuration'
  try {
    const config = { ...readConfig(), auth: readAuthConfig() }
    stage = 'server initialization'
    const running = await startServer(config)
    console.log(JSON.stringify({ event: 'server_started', host: config.host, port: config.port }))
    let stopping = false
    async function stop() {
      if (stopping) return
      stopping = true
      const deadline = setTimeout(() => running.server.closeAllConnections(), 10_000)
      deadline.unref()
      try { await running.close() }
      catch { process.exitCode = 1 }
      finally { clearTimeout(deadline) }
    }
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  } catch (error) {
    console.error(JSON.stringify({ event: 'startup_failed', type: error.name,
      detail: startupDiagnostic(error, stage) }))
    process.exitCode = 1
  }
}
