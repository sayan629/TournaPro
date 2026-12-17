# TournaPro backend

The Phase 6 API is a separate Node.js package. Express serves /api/v1, Mongoose manages MongoDB models and indexes, and bcrypt and JWT handle email/password authentication. The Vite frontend continues to use its mock workflows.

## Setup

1. Install Node.js 22 or later, then run npm ci in this directory.
2. Copy .env.example to .env. Generate a unique JWT secret with the command in the example and set JWT_SECRET locally. Never commit .env.
3. For local development, start MongoDB on loopback and use an isolated development database. The default URI is mongodb://127.0.0.1:27017/tournapro. For an authorized Atlas deployment, supply the Atlas URI for a database user with access to the designated database and configure its network access in Atlas.
4. Run npm start from this directory. Visit http://127.0.0.1:4000/api/v1/health. Run npm run dev to restart automatically on source changes.

The server listens after connecting to MongoDB and creating the authentication indexes. Initial connection failure exits without listening. If the connection later drops, the health endpoint returns 503. Atlas credentials were not configured in Phase 6. Applying the database configuration requires a separately authorized Atlas account and cluster, a database user, and approved network access. Email delivery, Google OAuth, and paid infrastructure are unconfigured.

| Environment variable | Purpose | Default |
| --- | --- | --- |
| NODE_ENV | development, test, or production | development |
| HOST | Listen address. Keep loopback for local development | 127.0.0.1 |
| PORT | HTTP port | 4000 |
| MONGODB_URI | Local MongoDB or authorized Atlas URI | Local URI in development only |
| CLIENT_URL | Allowed frontend origin, with HTTPS required in production | http://localhost:5173 in development only |
| JWT_SECRET | Unique application secret of at least 32 bytes | Required |
| JWT_EXPIRES_IN | Access-token lifetime in seconds, 60–3600 | 900 |
| BCRYPT_ROUNDS | bcrypt work factor, 10–14 | 12 |
| RESET_TOKEN_TTL_SECONDS | Recovery-token lifetime in seconds, 60–3600 | 900 |

## API contract

Use JSON request bodies where listed. Send protected requests with Authorization: Bearer followed by the access token. JSON successes have a data field. Errors have error.code, error.message, optional input details, and requestId. HTTP 204 has no body.

| Method and path | Request or access | Result |
| --- | --- | --- |
| GET /api/v1 | Public | 200 with API name and version |
| GET /api/v1/health | Public | 200 when MongoDB is connected, otherwise 503 |
| POST /api/v1/auth/register | fullName, email, password | 201 with user. Duplicate canonical email returns 409 |
| POST /api/v1/auth/login | email, password | 200 with user, accessToken, tokenType, and expiresIn in seconds |
| GET /api/v1/auth/me | Bearer token | 200 with current user |
| POST /api/v1/auth/logout | Bearer token | 204 and revocation of that session |
| POST /api/v1/auth/forgot-password | email | 202 with delivery status. The response neither returns a token nor indicates whether the account exists |
| POST /api/v1/auth/reset-password | token, password | 200 after password change and revocation of existing sessions. Invalid or expired tokens return 400 |

Registration requires a name of 2–100 characters and a password of at least 12 characters and at most 72 UTF-8 bytes. Email canonicalization trims whitespace and lowercases the address. Sign-up always creates a player, and extra fields such as role are rejected. The User model also includes avatarUrl, account status, emailVerified, and timestamps. Roles are player, team_manager, organizer, and admin. Non-player assignment is reserved for trusted backend operations in later phases. There is no public role mutation endpoint.

Invalid credentials or tokens return 401. Inactive accounts and role mismatches return 403. Authentication inputs share a limit of 20 attempts per IP per 15 minutes. The backend does not trust forwarded proxy addresses. A deployment behind a proxy will need a specific trusted-proxy policy and a shared limiter store before scaling horizontally.

## Authentication and recovery

Access tokens use HS256 with fixed issuer and audience, a server-generated session ID, expiry, and a credential version. Each protected request checks the session and the current user record, including account status. Role middleware checks the current role from the database. This makes revocation immediate but requires MongoDB lookups for authenticated calls. The API returns bearer tokens and does not set auth cookies. Use HTTPS outside local development. Browser token storage and refresh strategy belong to Phase 10.

Recovery uses a random 32-byte token and stores only its SHA-256 digest and expiry. Issuing a token replaces the preceding one. A conditional, atomic MongoDB update consumes it, changes the bcrypt hash, and increments the user’s credential version so existing JWT sessions stop working. Expired session rows are cleaned by a TTL index. Expired reset fields embedded in users do not delete the user document.

Recovery does not send email. The forgot-password endpoint returns delivery: not_configured. For a local manual test, register a fictional user against the loopback database, then run npm run reset:dev -- player@example.test in this directory. It prints a replacement token to your local terminal. Use that token with the reset-password endpoint and a new password. This command refuses hosted database URIs and non-development environments. Keep the output private. A real delivery adapter requires separate approval and configuration.

Helmet headers, scoped CORS, a JSON size cap, strict field validation, no-store authentication responses, and structured request logs are enabled. Request logs omit headers, bodies, URLs, and query strings. Password hashes and recovery fields are excluded from public responses. Duplicate registration intentionally returns 409, so registration is not an account-enumeration-resistant endpoint.

## Tests and structure

Run npm run check and npm test from this directory. Run npm run lint, npm test, and npm run build from the repository root. API tests use ephemeral loopback HTTP servers and an in-memory auth store. They verify real bcrypt and JWT operations, rate limits, recovery, and authorization. Model validation and connection lifecycle are exercised without writing to a configured database. Live Atlas integration is unverified.

- src/server.js and src/startup.js handle process startup and shutdown.
- src/app.js, src/config.js, src/database.js, src/http.js, and src/validation.js define the HTTP and persistence foundation.
- src/auth-models.js, src/auth.js, src/tokens.js, and src/recovery.js implement authentication.
- src/dev-reset.js is the loopback-only development token command.
- test/ contains isolated integration and model tests.
