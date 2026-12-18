import { randomBytes } from 'node:crypto'

export function memoryAuthStore() {
  const users = new Map()
  const sessions = new Map()
  return {
    users,
    async createUser(fields) {
      if ([...users.values()].some(user => user.email === fields.email)) throw Object.assign(new Error('Duplicate'), { code: 11000 })
      const user = { _id: randomBytes(12).toString('hex'), role: 'player', status: 'active',
        avatarUrl: null, emailVerified: false, sessionVersion: 0, ...fields }
      users.set(user._id, user)
      return user
    },
    async findByEmail(email) { return [...users.values()].find(user => user.email === email) },
    async findByGoogle(subject) { return [...users.values()].find(user => user.googleSubject === subject) },
    async linkGoogle(id, email, subject, fields) { const user = users.get(String(id)); return user?.email === email && !user.googleSubject && user.status === 'active' ? Object.assign(user, fields, { googleSubject: subject, emailVerified: true }) : null },
    async refreshGoogleAvatar(id, previous, avatarUrl) {
      const user = users.get(String(id))
      if (!user || user.status !== 'active' || (user.avatarUrl || null) !== previous || user.avatarKey || user.avatarMedia) return null
      return Object.assign(user, { avatarUrl })
    },
    async updateProfile(id, fields) { const user = users.get(id); return user?.status === 'active' ? Object.assign(user, fields) : null },
    async findUser(id) { return users.get(id) },
    async setResetToken(email, hash, expiresAt) {
      const user = [...users.values()].find(entry => entry.email === email && entry.status === 'active')
      if (!user) return false
      Object.assign(user, { resetTokenHash: hash, resetTokenExpiresAt: expiresAt })
      return true
    },
    async consumeResetToken(hash, now, passwordHash) {
      const user = [...users.values()].find(entry =>
        entry.resetTokenHash === hash && entry.resetTokenExpiresAt > now && entry.status === 'active')
      if (!user) return false
      delete user.resetTokenHash
      delete user.resetTokenExpiresAt
      user.passwordHash = passwordHash
      user.sessionVersion++
      return true
    },
    async createSession(id, userId, expiresAt) { sessions.set(id, { userId, expiresAt }) },
    async hasSession(id, userId, now) {
      const session = sessions.get(id)
      return session?.userId === userId && session.expiresAt > now
    },
    async deleteSession(id, userId) {
      if (sessions.get(id)?.userId === userId) sessions.delete(id)
    },
    async deleteAccount(id) {
      const user = users.get(id)
      if (!user || user.status !== 'active') return null
      if (user.role === 'admin' && [...users.values()].filter(item => item.role === 'admin' && item.status === 'active').length <= 1) return { lastAdmin: true }
      const image = user.avatarMedia || user.avatarKey
      for (const key of ['passwordHash', 'googleSubject', 'avatarKey', 'avatarMedia', 'resetTokenHash', 'resetTokenExpiresAt']) delete user[key]
      Object.assign(user, { fullName: 'Deleted user', email: id + '@deleted.invalid', role: 'player', status: 'inactive',
        avatarUrl: null, location: '', bio: '', updates: false, emailVerified: false, deletedAt: new Date(), sessionVersion: user.sessionVersion + 1 })
      for (const [key, session] of sessions) if (session.userId === id) sessions.delete(key)
      return { image }
    },
  }
}
