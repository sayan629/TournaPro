import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { ApiError } from './http.js'

const issuer = 'tournapro-api'
const audience = 'tournapro-client'

export function createTokens(config, store, clock = Date.now) {
  async function verify(token) {
    if (typeof token !== 'string' || !token || token.length > 2048) throw new ApiError(401, 'AUTH_REQUIRED', 'A valid bearer token is required.')
    let claims
    const now = clock()
    try {
      claims = jwt.verify(token, config.secret, { algorithms: ['HS256'], issuer, audience, clockTimestamp: Math.floor(now / 1000) })
      if (typeof claims !== 'object' || !Number.isInteger(claims.exp) || !Number.isInteger(claims.ver) ||
          !/^[a-f\d]{24}$/i.test(claims.sub || '') || typeof claims.jti !== 'string') throw new Error()
    } catch {
      throw new ApiError(401, 'INVALID_TOKEN', 'The access token is invalid or expired.')
    }
    if (!await store.hasSession(claims.jti, claims.sub, new Date(now))) throw new ApiError(401, 'INVALID_TOKEN', 'The access token is invalid or expired.')
    const user = await store.findUser(claims.sub)
    if (!user || user.sessionVersion !== claims.ver) throw new ApiError(401, 'INVALID_TOKEN', 'The access token is invalid or expired.')
    if (user.status !== 'active') throw new ApiError(403, 'INACTIVE_ACCOUNT', 'This account is unavailable.')
    const method = claims.amr === 'google' ? 'google' : 'password'
    return { user: { ...user, authMethod: method }, sessionId: claims.jti, expiresAt: claims.exp * 1000, issuedAt: claims.iat * 1000, method }
  }

  return {
    async issue(user, method = 'password') {
      const id = randomUUID()
      const issuedAt = Math.floor(clock() / 1000)
      const userId = String(user._id)
      const accessToken = jwt.sign({ iat: issuedAt, ver: user.sessionVersion, amr: method }, config.secret, {
        algorithm: 'HS256', issuer, audience, subject: userId, jwtid: id, expiresIn: config.expiresIn,
      })
      await store.createSession(id, userId, new Date((issuedAt + config.expiresIn) * 1000))
      return accessToken
    },
    verify,
    async authenticate(req, _res, next) {
      const token = /^Bearer ([A-Za-z0-9._-]+)$/i.exec(req.get('authorization') || '')?.[1]
      req.auth = await verify(token)
      next()
    },
  }
}

export function requireRole(...allowed) {
  return (req, _res, next) => {
    if (!req.auth) return next(new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required.'))
    if (!allowed.includes(req.auth.user.role)) return next(new ApiError(403, 'FORBIDDEN', 'You do not have permission for this action.'))
    next()
  }
}
