import { randomBytes, createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { OAuth2Client } from 'google-auth-library'
import { ApiError } from './http.js'
import { registrationRoles } from './auth-models.js'
import { googleAvatarUrl } from './competition/google-avatar.js'

const invalid = () => new ApiError(401, 'GOOGLE_AUTH_FAILED', 'Google sign-in could not be verified. Please try again.')
const random = () => randomBytes(32).toString('base64url')

export function googleProvider(config, origin) {
  if (!config.google) return null
  const redirectUri = origin + '/auth/google/callback'
  const client = new OAuth2Client(config.google.clientId, config.google.clientSecret, redirectUri)
  return {
    start(role = 'player') {
      if (!registrationRoles.includes(role)) throw new ApiError(400, 'INVALID_ROLE', 'Choose a valid account type.')
      const state = random(), nonce = random(), verifier = random()
      const proof = jwt.sign({ state, nonce, verifier, role }, config.secret, { algorithm: 'HS256', audience: 'tournapro-google-flow', expiresIn: '10m' })
      const url = client.generateAuthUrl({ scope: ['openid', 'email', 'profile'], state, nonce,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account' })
      return { url, proof }
    },
    async verify({ code, state, proof }) {
      try {
        const flow = jwt.verify(proof, config.secret, { algorithms: ['HS256'], audience: 'tournapro-google-flow' })
        if (flow.state !== state || !code) throw invalid()
        const { tokens } = await client.getToken({ code, codeVerifier: flow.verifier, redirect_uri: redirectUri })
        const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.google.clientId })
        const claims = ticket.getPayload()
        if (claims.nonce !== flow.nonce || claims.email_verified !== true || !claims.email || !claims.sub) throw invalid()
        return { claims, role: registrationRoles.includes(flow.role) ? flow.role : 'player' }
      } catch { throw invalid() }
    },
  }
}

export async function googleAccount(store, claims, linkingUser, role = 'player') {
  if (!claims?.sub || claims.email_verified !== true || typeof claims.email !== 'string' || !/^[^\s@]+@[^\s@]+$/.test(claims.email)) throw invalid()
  const email = claims.email.toLowerCase(), subject = String(claims.sub)
  const avatarUrl = claims.picture && claims.picture.length <= 2048 ? googleAvatarUrl(claims.picture) : null
  const linked = await store.findByGoogle(subject)
  if (linked) {
    if (linkingUser && String(linked._id) !== String(linkingUser._id)) throw new ApiError(409, 'GOOGLE_LINK_CONFLICT', 'This Google account is already linked.')
    // Refresh only Google-managed photos. Preserve a user's uploaded photo.
    if (avatarUrl && !linked.avatarMedia && !linked.avatarKey &&
        (!linked.avatarUrl || googleAvatarUrl(linked.avatarUrl)) && linked.avatarUrl !== avatarUrl) {
      return await store.refreshGoogleAvatar(linked._id, linked.avatarUrl || null, avatarUrl) || linked
    }
    return linked
  }
  const existing = await store.findByEmail(email)
  if (existing) {
    if (!linkingUser || String(linkingUser._id) !== String(existing._id)) throw new ApiError(409, 'GOOGLE_LINK_REQUIRED', 'Sign in to your existing TournaPro account first, then link Google.')
    const user = await store.linkGoogle(existing._id, email, subject, existing.avatarUrl ? {} : { avatarUrl })
    if (!user) throw new ApiError(409, 'GOOGLE_LINK_CONFLICT', 'This account cannot be linked. Contact support.')
    return user
  }
  if (linkingUser) throw new ApiError(409, 'GOOGLE_LINK_CONFLICT', 'Google email must match your existing account.')
  const fullName = (typeof claims.name === 'string' ? claims.name.trim() : '').slice(0, 100)
  try {
    return await store.createUser({ fullName: fullName.length >= 2 ? fullName : 'TournaPro Player', email, googleSubject: subject, emailVerified: true, avatarUrl, role: registrationRoles.includes(role) ? role : 'player' })
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'GOOGLE_LINK_CONFLICT', 'An account already exists. Please sign in again.')
    throw error
  }
}
