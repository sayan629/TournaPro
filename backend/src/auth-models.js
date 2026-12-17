import mongoose from 'mongoose'

const { Schema } = mongoose
export const roles = ['player', 'team_manager', 'organizer', 'admin']

const userSchema = new Schema({
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, match: /^[^\s@]+@[^\s@]+$/ },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: roles, default: 'player' },
  avatarUrl: { type: String, default: null, maxlength: 2048, match: /^https:\/\/[^\s]+$/i },
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' },
  emailVerified: { type: Boolean, default: false },
  sessionVersion: { type: Number, default: 0, min: 0, select: false },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      delete result.passwordHash
      delete result.sessionVersion
      return result
    },
  },
})

userSchema.index({ email: 1 }, { unique: true })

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

export async function mongoAuthStore(connection) {
  const { User, Session } = authModels(connection)
  await Promise.all([User.createIndexes(), Session.createIndexes()])
  return {
    createUser: fields => User.create(fields),
    findByEmail: email => User.findOne({ email }).select('+passwordHash +sessionVersion').lean(),
    findUser: id => User.findById(id).select('+sessionVersion').lean(),
    createSession: (id, userId, expiresAt) => Session.create({ _id: id, userId, expiresAt }),
    hasSession: async (id, userId, now) => Boolean(await Session.exists({ _id: id, userId, expiresAt: { $gt: now } })),
    deleteSession: (id, userId) => Session.deleteOne({ _id: id, userId }),
  }
}

export function publicUser(user) {
  return {
    id: String(user._id), fullName: user.fullName, email: user.email, role: user.role,
    avatarUrl: user.avatarUrl, status: user.status, emailVerified: user.emailVerified,
    createdAt: user.createdAt, updatedAt: user.updatedAt,
  }
}
