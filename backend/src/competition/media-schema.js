import mongoose from 'mongoose'
const { Schema } = mongoose
export const imageSchema = new Schema({
  provider: { type: String, enum: ['cloudinary'], required: true },
  publicId: { type: String, required: true },
  secureUrl: { type: String, required: true },
  deliveryType: { type: String, enum: ['upload', 'authenticated'], required: true },
}, { _id: false })
