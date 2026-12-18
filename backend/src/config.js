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
  const host = env.HOST || '127.0.0.1'
  if (env.TRUST_PROXY_LOOPBACK !== undefined && !['true', 'false'].includes(env.TRUST_PROXY_LOOPBACK)) throw new Error('Invalid TRUST_PROXY_LOOPBACK')
  const trustProxyLoopback = env.TRUST_PROXY_LOOPBACK === 'true'
  if (trustProxyLoopback && !['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error('TRUST_PROXY_LOOPBACK requires a loopback-only backend listener')
  }
  const mediaProvider = env.MEDIA_PROVIDER || (mode === 'production' ? 'cloudinary' : env.LOCAL_MEDIA === 'true' ? 'local' : 'none')
  if (!['none', 'local', 'cloudinary'].includes(mediaProvider)) throw new Error('Invalid MEDIA_PROVIDER')
  const cloudinary = { cloudName: env.CLOUDINARY_CLOUD_NAME, apiKey: env.CLOUDINARY_API_KEY, apiSecret: env.CLOUDINARY_API_SECRET }
  if (mediaProvider === 'cloudinary' && !Object.values(cloudinary).every(Boolean)) throw new Error('Cloudinary credentials are required')
  return {
    mode, mongoUri, origin, mediaProvider,
    cloudinary: mediaProvider === 'cloudinary' ? cloudinary : undefined,
    localMedia: mediaProvider === 'local' && mode === 'development' &&
      /^(127\.0\.0\.1|localhost)$/.test(env.HOST || '127.0.0.1') &&
      /^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//.test(mongoUri),
    host, trustProxyLoopback,
    port: integer(env.PORT, 4000, 'PORT', 1, 65535),
  }
}

export function readAuthConfig(env = process.env) {
  const secret = env.JWT_SECRET || ''
  if (Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET must contain at least 32 bytes of secret material')
  const codeSecret = env.TOURNAMENT_CODE_SECRET || secret
  if (Buffer.byteLength(codeSecret) < 32) throw new Error('TOURNAMENT_CODE_SECRET must contain at least 32 bytes of secret material')
  const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : undefined
  if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) throw new Error('Both Google OAuth credentials are required')
  return {
    secret, codeSecret, google,
    expiresIn: integer(env.JWT_EXPIRES_IN, 900, 'JWT_EXPIRES_IN', 60, 3600),
    bcryptRounds: integer(env.BCRYPT_ROUNDS, 12, 'BCRYPT_ROUNDS', 10, 14),
    resetTtl: integer(env.RESET_TOKEN_TTL_SECONDS, 900, 'RESET_TOKEN_TTL_SECONDS', 60, 3600),
  }
}
