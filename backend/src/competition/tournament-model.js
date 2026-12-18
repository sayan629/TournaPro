import mongoose from 'mongoose'
import { imageSchema } from './media-schema.js'
import { sports } from './validation.js'
import { formats, statuses } from './tournament-rules.js'

const { Schema } = mongoose
const schema = new Schema({
  name: { type: String, required: true, maxlength: 100 },
  slug: { type: String, required: true, maxlength: 80 },
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  sport: { type: String, enum: sports, required: true },
  format: { type: String, enum: formats, required: true },
  entryType: { type: String, enum: ['team', 'individual', 'pair'], required: true },
  visibility: { type: String, enum: ['public', 'private'], required: true },
  status: { type: String, enum: statuses, default: 'draft' },
  resumeStatus: { type: String, enum: statuses, select: false },
  capacity: { type: Number, required: true, min: 2, max: 256 },
  occupied: { type: Number, default: 0, min: 0, select: false },
  minRoster: Number, maxRoster: Number,
  opens: { type: Date, required: true }, closes: { type: Date, required: true },
  start: { type: Date, required: true }, end: { type: Date, required: true },
  location: { type: String, required: true }, venue: { type: String, required: true },
  timezone: { type: String, required: true }, description: String, rules: String,
  config: { type: Schema.Types.Mixed, required: true },
  moderation: { type: String, enum: ['approved', 'rejected', 'suspended', 'cancelled'] },
  bannerKey: String,
  bannerMedia: imageSchema,
  fixturesGeneratedAt: Date,
  fixtureRevision: { type: Number, default: 0, select: false },
  champion: { type: Schema.Types.ObjectId, ref: 'TournamentRegistration' },
}, { timestamps: true })
schema.index({ slug: 1 }, { unique: true })
schema.index({ visibility: 1, sport: 1, status: 1, start: 1, _id: 1 })
schema.index({ owner: 1, createdAt: -1, _id: -1 })

export async function tournamentModel(connection) {
  const model = connection.models.Tournament || connection.model('Tournament', schema)
  await model.createIndexes()
  return model
}
