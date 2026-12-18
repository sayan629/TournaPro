import mongoose from 'mongoose'
import { randomUUID } from 'node:crypto'
import { imageSchema } from './competition/media-schema.js'
import { avatarForUser } from './competition/google-avatar.js'

const { Schema } = mongoose
export const roles = ['player', 'team_manager', 'organizer', 'admin']
export const registrationRoles = ['player', 'team_manager', 'organizer']

const userSchema = new Schema({
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, match: /^[^\s@]+@[^\s@]+$/ },
  passwordHash: { type: String, select: false, required() { return !this.googleSubject } },
  googleSubject: { type: String, select: false },
  role: { type: String, enum: roles, default: 'player' },
  avatarUrl: { type: String, default: null, maxlength: 2048, match: /^(?:https:\/\/[^\s]+|\/api\/v1\/users\/[a-f0-9]{24}\/avatar)$/i },
  avatarKey: String,
  avatarMedia: imageSchema,
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' },
  location: { type: String, trim: true, maxlength: 100, default: '' },
  bio: { type: String, trim: true, maxlength: 300, default: '' },
  updates: { type: Boolean, default: true },
  emailVerified: { type: Boolean, default: false },
  sessionVersion: { type: Number, default: 0, min: 0, select: false },
  deletedAt: { type: Date },
  resetTokenHash: { type: String, select: false },
  resetTokenExpiresAt: { type: Date, select: false },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      delete result.passwordHash
      delete result.googleSubject
      delete result.sessionVersion
      delete result.resetTokenHash
      delete result.resetTokenExpiresAt
      return result
    },
  },
})

userSchema.index({ email: 1 }, { unique: true })
userSchema.index({ googleSubject: 1 }, { unique: true, sparse: true })
userSchema.index({ resetTokenHash: 1 }, { unique: true, sparse: true })

const sessionSchema = new Schema({
  _id: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true })
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export function authModels(connection) {
  return {
    User: connection.models.User || connection.model('User', userSchema),
    Session: connection.models.Session || connection.model('Session', sessionSchema),
  }
}

export async function mongoAuthStore(connection, AuditLog) {
  const { User, Session } = authModels(connection)
  await Promise.all([User.createIndexes(), Session.createIndexes()])
  return {
    createUser: fields => User.create(fields),
    findByEmail: email => User.findOne({ email }).select('+passwordHash +sessionVersion').lean(),
    findByGoogle: subject => User.findOne({ googleSubject: subject }).select('+sessionVersion').lean(),
    linkGoogle: (id, email, subject, fields) => User.findOneAndUpdate({ _id: id, email, status: 'active', googleSubject: { $exists: false } }, { $set: { ...fields, googleSubject: subject, emailVerified: true } }, { returnDocument: 'after', runValidators: true }).select('+sessionVersion').lean(),
    refreshGoogleAvatar: (id, previous, avatarUrl) => User.findOneAndUpdate({
      _id: id, status: 'active', avatarUrl: previous, avatarKey: null, avatarMedia: null,
    }, { $set: { avatarUrl } }, { returnDocument: 'after', runValidators: true }).lean(),
    updateProfile: (id, fields) => User.findOneAndUpdate({ _id: id, status: 'active' }, { $set: fields }, { returnDocument: 'after', runValidators: true }).lean(),
    findUser: id => User.findById(id).select('+sessionVersion').lean(),
    createSession: (id, userId, expiresAt) => Session.create({ _id: id, userId, expiresAt }),
    hasSession: async (id, userId, now) => Boolean(await Session.exists({ _id: id, userId, expiresAt: { $gt: now } })),
    deleteSession: (id, userId) => Session.deleteOne({ _id: id, userId }),
    async deleteAccount(id) {
      return connection.transaction(async session => {
        // Share the administrator lock with role and status changes.
        await connection.model('AdminLock').updateOne({ _id: 'users' }, { $inc: { revision: 1 } }, { session })
        const user = await User.findOne({ _id: id, status: 'active', deletedAt: { $exists: false } }).session(session)
        if (!user) return null
        if (user.role === 'admin' && await User.countDocuments({ role: 'admin', status: 'active' }).session(session) <= 1) {
          return { lastAdmin: true }
        }
        const image = user.avatarMedia?.toObject?.() || user.avatarMedia || user.avatarKey
        await User.updateOne({ _id: id }, {
          $set: { fullName: 'Deleted user', email: randomUUID() + '@deleted.invalid', status: 'inactive',
            role: 'player', location: '', bio: '', updates: false, emailVerified: false, avatarUrl: null, deletedAt: new Date() },
          $unset: { passwordHash: '', googleSubject: '', avatarKey: '', avatarMedia: '', resetTokenHash: '', resetTokenExpiresAt: '' },
          $inc: { sessionVersion: 1 },
        }, { session })
        await Session.deleteMany({ userId: id }, { session })
        if (AuditLog) await AuditLog.create([{ actor: id, target: id, targetType: 'user', action: 'account.deleted' }], { session })
        return { image }
      })
    },
    async setResetToken(email, hash, expiresAt) {
      const result = await User.updateOne({ email, status: 'active', passwordHash: { $exists: true } }, {
        $set: { resetTokenHash: hash, resetTokenExpiresAt: expiresAt },
      })
      return result.matchedCount === 1
    },
    async consumeResetToken(hash, now, passwordHash) {
      // An atomic update prevents token reuse and invalidates all previously issued sessions.
      const result = await User.updateOne({ resetTokenHash: hash, resetTokenExpiresAt: { $gt: now }, status: 'active' }, {
        $set: { passwordHash },
        $unset: { resetTokenHash: '', resetTokenExpiresAt: '' },
        $inc: { sessionVersion: 1 },
      })
      return result.modifiedCount === 1
    },
  }
}

export function publicUser(user) {
  return {
    id: String(user._id), fullName: user.fullName, email: user.email, role: user.role,
    avatarUrl: avatarForUser(user), location: user.location || '', bio: user.bio || '', updates: user.updates ?? true, status: user.status, emailVerified: user.emailVerified,
    createdAt: user.createdAt, updatedAt: user.updatedAt,
  }
}
