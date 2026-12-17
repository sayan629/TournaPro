import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { ApiError } from './http.js'

function digest(token) {
  return createHash('sha256').update(token).digest('hex')
}

export function createRecovery({ config, store, clock = Date.now }) {
  return {
    async issue(email) {
      const token = randomBytes(32).toString('base64url')
      const expiresAt = new Date(clock() + config.resetTtl * 1000)
      const stored = await store.setResetToken(email, digest(token), expiresAt)
      return stored ? token : null
    },
    async reset(token, password) {
      const passwordHash = await bcrypt.hash(password, config.bcryptRounds)
      const consumed = await store.consumeResetToken(digest(token), new Date(clock()), passwordHash)
      if (!consumed) throw new ApiError(400, 'INVALID_RESET_TOKEN', 'The reset token is invalid or expired.')
    },
  }
}

export function isLocalResetDatabase(uri) {
  try {
    const parsed = new URL(uri)
    return parsed.protocol === 'mongodb:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) &&
      !parsed.username && !parsed.password && !parsed.search && !parsed.hash &&
      /^\/tournapro(?:_dev(?:_[a-z0-9_]+)?)?$/.test(parsed.pathname)
  } catch {
    return false
  }
}
