import { randomUUID } from 'node:crypto'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { ApiError, errorHandler, respond } from './http.js'

export function createApp({ config, databaseReady, mountRoutes, log = entry => console.log(JSON.stringify(entry)) }) {
  const app = express()
  app.disable('x-powered-by')
  if (config.trustProxyLoopback) app.set('trust proxy', 'loopback')
  app.use((req, res, next) => {
    req.id = randomUUID()
    res.setHeader('X-Request-ID', req.id)
    const start = performance.now()
    res.on('finish', () => log({
      event: 'request', requestId: req.id, method: req.method,
      status: res.statusCode, durationMs: Math.round(performance.now() - start),
    }))
    next()
  })
  app.use(helmet({ strictTransportSecurity: config.mode === 'production' ? undefined : false }))
  app.use((req, _res, next) => {
    const origin = req.get('Origin')
    if (origin && config.origin && origin !== config.origin) return next(new ApiError(403, 'ORIGIN_FORBIDDEN', 'Origin is not permitted.'))
    next()
  })
  app.use(cors({ origin: config.origin, allowedHeaders: ['Authorization', 'Content-Type'], exposedHeaders: ['X-Request-ID'] }))
  app.use(rateLimit({
    windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false,
    skip: req => req.path === '/api/v1/health',
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many requests. Try again later.')),
  }))
  app.use(express.json({ limit: '16kb' }))

  const api = express.Router()
  api.get('/', (_req, res) => respond(res, { name: 'TournaPro API', version: 'v1' }))
  api.get('/health', (_req, res) => {
    const ready = databaseReady()
    return respond(res, { status: ready ? 'ok' : 'unavailable', database: ready ? 'connected' : 'disconnected' }, ready ? 200 : 503)
  })
  mountRoutes?.(api)
  app.use('/api/v1', api)
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Endpoint not found.')))
  app.use(errorHandler(log))
  return app
}
