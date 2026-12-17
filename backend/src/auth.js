import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import { body } from 'express-validator'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import { ApiError, respond } from './http.js'
import { publicUser } from './auth-models.js'
import { createTokens } from './tokens.js'
import { emailField, passwordField, validateBody } from './validation.js'

export async function createAuth({ config, store, clock = Date.now }) {
  const router = Router()
  const tokens = createTokens(config, store, clock)
  const dummyHash = await bcrypt.hash(randomBytes(32).toString('hex'), config.bcryptRounds)
  const throttle = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many authentication attempts. Try again later.')),
  })
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next() })

  router.post('/register', throttle, validateBody(
    body('fullName').isString().withMessage('Full name is required.').bail().trim()
      .isLength({ min: 2, max: 100 }).withMessage('Full name must contain 2 to 100 characters.'),
    emailField(), passwordField(12)
  ), async (req, res) => {
    const { fullName, email, password } = req.validated
    const passwordHash = await bcrypt.hash(password, config.bcryptRounds)
    const user = await store.createUser({ fullName, email, passwordHash })
    return respond(res, { user: publicUser(user) }, 201)
  })

  router.post('/login', throttle, validateBody(emailField(), passwordField(1)), async (req, res) => {
    const { email, password } = req.validated
    const user = await store.findByEmail(email)
    const matches = await bcrypt.compare(password, user?.passwordHash || dummyHash)
    if (!user || !matches) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
    if (user.status !== 'active') throw new ApiError(403, 'INACTIVE_ACCOUNT', 'This account is unavailable.')
    const accessToken = await tokens.issue(user)
    return respond(res, { user: publicUser(user), accessToken, tokenType: 'Bearer', expiresIn: config.expiresIn })
  })

  router.get('/me', tokens.authenticate, (req, res) => respond(res, { user: publicUser(req.auth.user) }))
  router.post('/logout', tokens.authenticate, async (req, res) => {
    await store.deleteSession(req.auth.sessionId, String(req.auth.user._id))
    return res.status(204).end()
  })

  return { router, authenticate: tokens.authenticate }
}
