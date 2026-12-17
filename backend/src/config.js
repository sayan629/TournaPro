function integer(value, fallback, name, min, max) {
  const number = value === undefined ? fallback : Number(value)
  if (!Number.isInteger(number) || number < min || number > max) throw new Error('Invalid ' + name)
  return number
}

export function readConfig(env = process.env) {
  const mode = env.NODE_ENV || 'development'
  if (!['development', 'test', 'production'].includes(mode)) throw new Error('Invalid NODE_ENV')
  const mongoUri = env.MONGODB_URI || (mode === 'production' ? '' : 'mongodb://127.0.0.1:27017/tournapro')
  if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) throw new Error('MONGODB_URI must be a MongoDB connection string')
  const clientUrl = env.CLIENT_URL || (mode === 'production' ? '' : 'http://localhost:5173')
  let origin
  try {
    const url = new URL(clientUrl)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash || (mode === 'production' && url.protocol !== 'https:')) throw new Error()
    origin = url.origin
  } catch {
    throw new Error('CLIENT_URL must be a frontend origin (HTTPS in production)')
  }
  return {
    mode, mongoUri, origin,
    host: env.HOST || '127.0.0.1',
    port: integer(env.PORT, 4000, 'PORT', 1, 65535),
  }
}
