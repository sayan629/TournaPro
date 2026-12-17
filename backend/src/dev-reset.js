import { readAuthConfig, readConfig } from './config.js'
import { openDatabase } from './database.js'
import { mongoAuthStore } from './auth-models.js'
import { createRecovery, isLocalResetDatabase } from './recovery.js'

try {
  const config = readConfig()
  if (config.mode !== 'development' || !isLocalResetDatabase(config.mongoUri)) {
    throw new Error('This CLI is restricted to loopback MongoDB and the tournapro or tournapro_dev database in development mode.')
  }
  const email = process.argv[2]?.trim().toLowerCase()
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    throw new Error('Provide the registered test account’s email address.')
  }
  const auth = readAuthConfig()
  const connection = await openDatabase(config.mongoUri)
  try {
    const recovery = createRecovery({ config: auth, store: await mongoAuthStore(connection) })
    const token = await recovery.issue(email)
    if (!token) throw new Error('No active local account found for that email.')
    process.stdout.write(token + '\n')
  } finally {
    await connection.close()
  }
} catch (error) {
  // Database error messages may contain connection details.
  const safe = ['Error', 'TypeError'].includes(error.name) && [
    'This CLI is restricted', 'Provide the registered', 'No active local account', 'JWT_SECRET', 'Invalid ', 'MONGODB_URI', 'CLIENT_URL',
  ].some(prefix => error.message.startsWith(prefix))
  console.error(safe ? error.message : 'Could not create a local reset token. Check the development database configuration.')
  process.exitCode = 1
}
