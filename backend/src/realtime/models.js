import mongoose from 'mongoose'

const { Schema } = mongoose
const ref = (model, required = true) => ({ type: Schema.Types.ObjectId, ref: model, required })
const notice = new Schema({
  recipient: ref('User'), tournament: ref('Tournament'), match: ref('Match', false),
  registration: ref('TournamentRegistration', false), announcement: ref('Announcement', false),
  type: { type: String, required: true }, status: String, readAt: Date,
}, { timestamps: true })
notice.index({ recipient: 1, createdAt: -1, _id: -1 })
notice.index({ recipient: 1, readAt: 1, createdAt: -1 })

const announcement = new Schema({
  tournament: ref('Tournament'), author: ref('User'),
  title: { type: String, maxlength: 120, required: true },
  body: { type: String, maxlength: 4000, required: true },
}, { timestamps: true })
announcement.index({ tournament: 1, createdAt: -1, _id: -1 })

export async function communicationModels(connection) {
  const schemas = { Notification: notice, Announcement: announcement }
  const models = Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [
    name, connection.models[name] || connection.model(name, schema),
  ]))
  await Promise.all(Object.values(models).map(model => model.createIndexes()))
  return models
}
