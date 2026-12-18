import { readConfig } from './config.js'
import { openDatabase } from './database.js'
import { authModels } from './auth-models.js'
import { adminModels } from './admin/models.js'

let database
try {
  const email = process.argv[2]?.trim().toLowerCase()
  if (!email || !process.argv.includes('--confirm-bootstrap')) throw new Error('Explicit operator confirmation required.')
  const config = readConfig()
  database = await openDatabase(config.mongoUri)
  const { User } = authModels(database)
  const { AdminLock, AuditLog } = await adminModels(database)
  await database.transaction(async session => {
    await AdminLock.updateOne({ _id: 'users' }, { $inc: { revision: 1 } }, { session })
    if (await User.exists({ role: 'admin', status: 'active' }).session(session)) throw new Error('An active admin already exists.')
    const user = await User.findOneAndUpdate({ email, status: 'active' }, { $set: { role: 'admin' }, $inc: { sessionVersion: 1 } },
      { session, returnDocument: 'before' })
    if (!user) throw new Error('No active matching account.')
    await AuditLog.create([{ actor: user._id, target: user._id, targetType: 'user', action: 'user.bootstrap_admin',
      metadata: { before: user.role, after: 'admin', source: 'trusted_local_cli' } }], { session })
  })
  console.log('First active administrator assigned. Sign in again.')
} catch (error) {
  const allowed = ['Explicit operator confirmation required.', 'An active admin already exists.', 'No active matching account.']
  console.error(allowed.includes(error.message) ? error.message : 'Administrator bootstrap failed. Check the backend configuration.')
  process.exitCode = 1
} finally {
  await database?.close()
}
