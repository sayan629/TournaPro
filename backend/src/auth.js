import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import { body } from 'express-validator'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcrypt'
import { ApiError, respond } from './http.js'
import { publicUser, registrationRoles } from './auth-models.js'
import { createTokens } from './tokens.js'
import { createRecovery } from './recovery.js'
import { emailField, passwordField, validateBody } from './validation.js'
import { googleAccount, googleProvider } from './google-auth.js'

export async function createAuth({ config, store, origin, google = googleProvider(config, origin), clock = Date.now, deliverReset, auditSecurity = async () => {}, removeAvatar = async () => {} }) {
  const router = Router()
  const tokens = createTokens(config, store, clock)
  const recovery = createRecovery({ config, store, clock })
  const dummyHash = await bcrypt.hash(randomBytes(32).toString('hex'), config.bcryptRounds)
  const throttle = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many authentication attempts. Try again later.')),
  })
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next() })

  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: origin?.startsWith('https:'), path: '/api/v1/auth/google' }
  router.get('/google/start', throttle, (req, res) => {
    if (!google) throw new ApiError(503, 'GOOGLE_NOT_CONFIGURED', 'Google sign-in is awaiting configuration.')
    const role = req.query.role ?? 'player'
    if (!registrationRoles.includes(role)) throw new ApiError(400, 'INVALID_ROLE', 'Choose a valid account type.')
    const flow = google.start(role)
    res.cookie('tp_google', flow.proof, { ...cookieOptions, maxAge: 600000 })
    respond(res, { url: flow.url })
  })
  router.post('/google/complete', throttle, validateBody(body('code').isString().isLength({ min: 1, max: 2048 }), body('state').isString().isLength({ min: 1, max: 128 })), async (req, res) => {
    if (!google) throw new ApiError(503, 'GOOGLE_NOT_CONFIGURED', 'Google sign-in is awaiting configuration.')
    const proof = /(?:^|;\s*)tp_google=([^;]+)/.exec(req.get('cookie') || '')?.[1]
    res.clearCookie('tp_google', cookieOptions)
    const bearer = /^Bearer ([A-Za-z0-9._-]+)$/i.exec(req.get('authorization') || '')?.[1]
    const linkingUser = bearer ? (await tokens.verify(bearer)).user : undefined
    const { claims, role } = await google.verify({ ...req.validated, proof })
    const user = await googleAccount(store, claims, linkingUser, role)
    if (user.status !== 'active') throw new ApiError(403, 'INACTIVE_ACCOUNT', 'This account is unavailable.')
    const accessToken = await tokens.issue(user, 'google')
    await auditSecurity(String(user._id), 'auth.google')
    respond(res, { user: { ...publicUser(user), authMethod: 'google' }, accessToken, tokenType: 'Bearer', expiresIn: config.expiresIn })
  })

  router.post('/register', throttle, validateBody(
    body('fullName').isString().withMessage('Full name is required.').bail().trim()
      .isLength({ min: 2, max: 100 }).withMessage('Full name must contain 2 to 100 characters.'),
    emailField(), passwordField(6), body('role').optional().isString().bail().isIn(registrationRoles).withMessage('Choose a valid account type.')
  ), async (req, res) => {
    const { fullName, email, password, role = 'player' } = req.validated
    const passwordHash = await bcrypt.hash(password, config.bcryptRounds)
    const user = await store.createUser({ fullName, email, passwordHash, role })
    return respond(res, { user: publicUser(user) }, 201)
  })

  router.post('/login', throttle, validateBody(emailField(), passwordField(1)), async (req, res) => {
    const { email, password } = req.validated
    const user = await store.findByEmail(email)
    const matches = await bcrypt.compare(password, user?.passwordHash || dummyHash)
    if (!user?.passwordHash || !matches) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
    if (user.status !== 'active') throw new ApiError(403, 'INACTIVE_ACCOUNT', 'This account is unavailable.')
    const accessToken = await tokens.issue(user)
    await auditSecurity(String(user._id), 'auth.login')
    return respond(res, { user: publicUser(user), accessToken, tokenType: 'Bearer', expiresIn: config.expiresIn })
  })

  router.get('/me', tokens.authenticate, (req, res) => respond(res, { user: { ...publicUser(req.auth.user), authMethod: req.auth.method } }))
  router.patch('/me', tokens.authenticate, validateBody(
    body('fullName').optional().isString().bail().trim().isLength({ min: 2, max: 100 }),
    body('location').optional().isString().bail().trim().isLength({ max: 100 }),
    body('bio').optional().isString().bail().trim().isLength({ max: 300 }),
    body('updates').optional().custom(value => typeof value === 'boolean')
  ), async (req, res) => {
    if (!Object.keys(req.validated).length) throw new ApiError(400, 'INVALID_INPUT', 'No profile changes supplied.')
    const user = await store.updateProfile(String(req.auth.user._id), req.validated)
    if (!user) throw new ApiError(403, 'INACTIVE_ACCOUNT', 'This account is unavailable.')
    respond(res, { user: { ...publicUser(user), authMethod: req.auth.method } })
  })
  router.post('/logout', tokens.authenticate, async (req, res) => {
    await store.deleteSession(req.auth.sessionId, String(req.auth.user._id))
    await auditSecurity(String(req.auth.user._id), 'auth.logout')
    return res.status(204).end()
  })

  router.delete('/me', throttle, tokens.authenticate, validateBody(
    body('confirmation').isString().bail().equals('DELETE').withMessage('Type DELETE to confirm.'),
    body('password').optional().isString()
  ), async (req, res) => {
    const { user, method, issuedAt } = req.auth
    if (method === 'google') {
      if (!Number.isFinite(issuedAt) || clock() - issuedAt > 10 * 60 * 1000) {
        throw new ApiError(403, 'RECENT_SIGN_IN_REQUIRED', 'Sign out and sign in with Google again before deleting your account.')
      }
    } else {
      const password = req.validated.password || ''
      if (Buffer.byteLength(password) > 72 || password.includes('\0')) throw new ApiError(403, 'INVALID_CREDENTIALS', 'Password is incorrect.')
      const stored = await store.findByEmail(user.email)
      if (!stored?.passwordHash || !await bcrypt.compare(password, stored.passwordHash)) {
        throw new ApiError(403, 'INVALID_CREDENTIALS', 'Password is incorrect.')
      }
    }
    const result = await store.deleteAccount(String(user._id))
    if (!result) throw new ApiError(403, 'INACTIVE_ACCOUNT', 'This account is unavailable.')
    if (result.lastAdmin) throw new ApiError(409, 'LAST_ADMIN', 'Assign another active platform administrator before deleting this account.')
    if (result.image) {
      try { await removeAvatar(result.image) }
      catch { console.error(JSON.stringify({ event: 'deleted_account_avatar_cleanup_failed' })) }
    }
    return res.status(204).end()
  })

  router.post('/forgot-password', throttle, validateBody(emailField()), async (req, res) => {
    const { email } = req.validated
    const token = await recovery.issue(email)
    if (token && deliverReset) {
      // Queue delivery if a trusted adapter is configured. A delivery failure
      // must not distinguish registered addresses in the public response.
      try { await deliverReset({ email, token }) }
      catch { /* No provider is wired in Phase 6. */ }
    }
    return respond(res, {
      message: deliverReset ? 'If an eligible account exists, a reset request can be processed.' : 'Email delivery is not configured.',
      delivery: deliverReset ? 'configured' : 'not_configured',
    }, 202)
  })

  router.post('/reset-password', throttle, validateBody(
    body('token').isString().bail().matches(/^[A-Za-z0-9_-]{43}$/).withMessage('Enter the reset token.'),
    passwordField(6)
  ), async (req, res) => {
    await recovery.reset(req.validated.token, req.validated.password)
    return respond(res, { message: 'Password updated. Sign in again to continue.' })
  })

  return { router, authenticate: tokens.authenticate, verifyToken: tokens.verify }
}
