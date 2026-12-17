import mongoose from 'mongoose'

export async function openDatabase(uri, createConnection = mongoose.createConnection.bind(mongoose)) {
  const connection = createConnection(uri, { serverSelectionTimeoutMS: 5_000, bufferCommands: false })
  try {
    await connection.asPromise()
    return connection
  } catch (error) {
    await connection.destroy().catch(() => {})
    throw error
  }
}
