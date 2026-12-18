const configMessages = new Set([
  'Invalid NODE_ENV',
  'MONGODB_URI must be a MongoDB connection string',
  'CLIENT_URL must be a frontend origin (HTTPS in production)',
  'Invalid TRUST_PROXY_LOOPBACK',
  'TRUST_PROXY_LOOPBACK requires a loopback-only backend listener',
  'Invalid MEDIA_PROVIDER',
  'Cloudinary credentials are required',
  'JWT_SECRET must contain at least 32 bytes of secret material',
  'TOURNAMENT_CODE_SECRET must contain at least 32 bytes of secret material',
  'Both Google OAuth credentials are required',
  ...['PORT', 'JWT_EXPIRES_IN', 'BCRYPT_ROUNDS', 'RESET_TOKEN_TTL_SECONDS'].map(key => 'Invalid ' + key),
])

// Never include raw error messages, connection strings or environment values.
export function startupDiagnostic(error, stage) {
  if (stage === 'configuration' && configMessages.has(error?.message)) return error.message
  if (error?.name === 'MongoServerSelectionError') return 'MongoDB connection failed. Check Atlas network access, cluster status and MONGODB_URI.'
  if (error?.name === 'MongoParseError') return 'MongoDB connection string could not be parsed. Check MONGODB_URI.'
  if (error?.code === 18) return 'MongoDB authentication failed. Check the database username and password in MONGODB_URI.'
  if (error?.code === 'EADDRINUSE') return 'The configured port is already in use.'
  if (error?.code === 'EADDRNOTAVAIL') return 'The configured host cannot be bound. On Render set HOST=0.0.0.0.'
  return 'Startup failed during ' + (stage === 'configuration' ? 'configuration' : 'server initialization') + '. Check service settings and database permissions.'
}
