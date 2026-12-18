import mongoose from 'mongoose'
import { imageSchema } from './media-schema.js'
import { sports } from './validation.js'

const { Schema } = mongoose
const reference = ref => ({ type: Schema.Types.ObjectId, ref, required: true })
const teamSchema = new Schema({
  name: { type: String, required: true, maxlength: 80 },
  nameKey: { type: String, required: true, select: false },
  sport: { type: String, enum: sports, required: true },
  owner: reference('User'),
  location: { type: String, maxlength: 100 },
  description: { type: String, maxlength: 600 },
  logoKey: String,
  logoMedia: imageSchema,
  active: { type: Boolean, default: true },
  moderation: { type: String, enum: ['approved', 'suspended'] },
  revision: { type: Number, default: 0, select: false },
}, { timestamps: true })
teamSchema.index({ owner: 1, sport: 1, nameKey: 1 }, { unique: true })
teamSchema.index({ active: 1, sport: 1, createdAt: -1, _id: -1 })

const membershipSchema = new Schema({
  team: reference('Team'),
  user: reference('User'),
  role: { type: String, enum: ['member', 'manager'], default: 'member' },
  position: { type: String, maxlength: 80 },
}, { timestamps: true })
membershipSchema.index({ team: 1, user: 1 }, { unique: true })
membershipSchema.index({ user: 1, team: 1 })

const invitationSchema = new Schema({
  team: reference('Team'),
  user: reference('User'),
  kind: { type: String, enum: ['invitation', 'request'], required: true },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
}, { timestamps: true })
invitationSchema.index({ team: 1, user: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } })
invitationSchema.index({ user: 1, status: 1, createdAt: -1 })
invitationSchema.index({ team: 1, status: 1, createdAt: -1 })

export async function teamModels(connection) {
  const models = Object.fromEntries(Object.entries({ Team: teamSchema, TeamMembership: membershipSchema, TeamInvitation: invitationSchema })
    .map(([name, schema]) => [name, connection.models[name] || connection.model(name, schema)]))
  await Promise.all(Object.values(models).map(model => model.createIndexes()))
  return models
}
