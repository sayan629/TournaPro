import mongoose from 'mongoose'

const { Schema } = mongoose
export const registrationStates = ['pending', 'approved', 'rejected', 'withdrawn']
const schema = new Schema({
  tournament: { type: Schema.Types.ObjectId, ref: 'Tournament', required: true },
  applicant: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  entryType: { type: String, enum: ['team', 'individual', 'pair'], required: true },
  team: { type: Schema.Types.ObjectId, ref: 'Team' },
  participantUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  roster: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  status: { type: String, enum: registrationStates, default: 'pending' },
  active: { type: Boolean, default: true, select: false },
  note: { type: String, maxlength: 600 },
  reason: { type: String, maxlength: 600 },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
  withdrawnAt: Date,
}, { timestamps: true })
schema.index({ tournament: 1, team: 1 }, { unique: true, partialFilterExpression: { active: true, entryType: 'team' } })
schema.index({ tournament: 1, participantUsers: 1 }, { unique: true,
  partialFilterExpression: { active: true, entryType: { $in: ['individual', 'pair'] } } })
schema.index({ tournament: 1, status: 1, createdAt: -1, _id: -1 })
schema.index({ applicant: 1, createdAt: -1, _id: -1 })

export async function registrationModel(connection) {
  const model = connection.models.TournamentRegistration || connection.model('TournamentRegistration', schema)
  await model.createIndexes()
  return model
}
