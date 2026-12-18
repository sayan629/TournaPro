import mongoose from 'mongoose'

const { Schema } = mongoose
const ref = (model, required = true) => ({ type: Schema.Types.ObjectId, ref: model, required })
export const reportStates = ['pending', 'under_review', 'resolved', 'dismissed']
export const reportTargets = ['user', 'team', 'tournament']
export const reportCategories = ['harassment', 'spam', 'inappropriate_content', 'fraud', 'rules_violation', 'other']
const report = new Schema({
  reporter: ref('User'), targetType: { type: String, enum: reportTargets, required: true },
  target: { type: Schema.Types.ObjectId, required: true },
  category: { type: String, enum: reportCategories, required: true },
  description: { type: String, required: true, maxlength: 2000 },
  status: { type: String, enum: reportStates, default: 'pending' },
  open: { type: Boolean, default: true, select: false },
  decisionNote: { type: String, maxlength: 1000, select: false },
  reviewedBy: ref('User', false),
}, { timestamps: true })
report.index({ reporter: 1, targetType: 1, target: 1 }, { unique: true, partialFilterExpression: { open: true } })
report.index({ reporter: 1, createdAt: -1, _id: -1 })
report.index({ status: 1, createdAt: -1, _id: -1 })

const audit = new Schema({
  actor: ref('User'),
  action: { type: String, required: true },
  targetType: { type: String, required: true }, target: { type: Schema.Types.ObjectId, required: true },
  metadata: Schema.Types.Mixed,
}, { timestamps: { createdAt: true, updatedAt: false } })
audit.index({ createdAt: -1, _id: -1 })
audit.index({ actor: 1, createdAt: -1 })
audit.index({ targetType: 1, target: 1, createdAt: -1 })

const lock = new Schema({ _id: String, revision: { type: Number, default: 0 } })

export async function adminModels(connection) {
  const models = Object.fromEntries(Object.entries({ Report: report, AuditLog: audit, AdminLock: lock }).map(([name, schema]) =>
    [name, connection.models[name] || connection.model(name, schema)]))
  await Promise.all(Object.values(models).map(model => model.createIndexes()))
  await models.AdminLock.updateOne({ _id: 'users' }, { $setOnInsert: { revision: 0 } }, { upsert: true })
  return models
}
