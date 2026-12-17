import mongoose from 'mongoose'

const { Schema } = mongoose
const ref = (model, required = true) => ({ type: Schema.Types.ObjectId, ref: model, required })
const group = new Schema({
  tournament: ref('Tournament'), key: { type: String, required: true },
  participants: [ref('TournamentRegistration')],
}, { timestamps: true })
group.index({ tournament: 1, key: 1 }, { unique: true })

const match = new Schema({
  tournament: ref('Tournament'), key: { type: String, required: true },
  stage: { type: String, enum: ['league', 'group', 'knockout'], required: true },
  group: String, round: Number, ordinal: Number,
  sides: { type: [ref('TournamentRegistration', false)], default: [] },
  qualification: { type: [String], default: undefined },
  next: String, nextSlot: Number,
  status: { type: String, enum: ['scheduled', 'live', 'paused', 'completed', 'cancelled', 'bye'], required: true },
  winner: ref('TournamentRegistration', false),
  score: Schema.Types.Mixed,
  outcome: { type: String, enum: ['win', 'draw'] },
  scheduledAt: Date, venue: String, scheduleReason: String,
}, { timestamps: true })
match.index({ tournament: 1, key: 1 }, { unique: true })
match.index({ tournament: 1, stage: 1, round: 1, ordinal: 1 })
match.index({ tournament: 1, scheduledAt: 1, status: 1 })

const audit = new Schema({
  match: ref('Match'), actor: ref('User'), action: { type: String, required: true },
  previousStatus: String, status: String, before: Schema.Types.Mixed, after: Schema.Types.Mixed, reason: String,
}, { timestamps: true })
audit.index({ match: 1, createdAt: -1, _id: -1 })

const standing = new Schema({
  tournament: ref('Tournament'), group: { type: String, default: '' }, participant: ref('TournamentRegistration'),
  played: Number, won: Number, lost: Number, drawn: Number, points: Number,
  metrics: Schema.Types.Mixed, rank: Number, qualification: String,
}, { timestamps: true })
standing.index({ tournament: 1, group: 1, participant: 1 }, { unique: true })
standing.index({ tournament: 1, group: 1, rank: 1 })

export async function matchModels(connection) {
  const schemas = { Group: group, Match: match, MatchAudit: audit, Standing: standing }
  const models = Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [
    name, connection.models[name] || connection.model(name, schema),
  ]))
  await Promise.all(Object.values(models).map(model => model.createIndexes()))
  return models
}
