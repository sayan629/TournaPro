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

## Phase 7: teams, tournaments and registrations

Phase 7 shares the Express process, database connection, response envelope, and bearer-token authentication from Phase 6. No frontend screens or mock workflows were changed. The current Atlas connection was verified with the running server before development. Automated writes and concurrency tests use isolated mocks. For live local testing of writes, use a disposable loopback MongoDB replica set (including a single-member development replica set). A standalone MongoDB instance does not support the transactions used by team and registration APIs.

### Routes and permissions

All paths below start with /api/v1. Use JSON bodies except for PNG uploads. Action routes shown without fields expect an empty JSON object. Team and registration path IDs are MongoDB ObjectIds. Tournament GET accepts an ID or slug. List endpoints return items, page, limit, and total. Page defaults to 1 and limit to 20, with limits of 1–100.

| Method and path | Access and purpose |
| --- | --- |
| GET /teams, GET /teams/:teamId | Public active teams. List optionally filters by sport. |
| POST /teams | Team manager or admin. Body: name, sport, optional location and description. Creator becomes owner and roster manager. |
| PATCH /teams/:teamId | Owner, delegated manager, or admin. Partial update of name, location, or description. Sport is immutable. |
| DELETE /teams/:teamId | Owner or admin. Soft-deactivates the team. Active registrations must be resolved first. |
| GET /teams/:teamId/roster | Members, managers, or admins. Roster returns account references and positions without emails. |
| POST /teams/:teamId/members | Team management permission. Body: userId and optional position. Account must be active. |
| PATCH /teams/:teamId/members/:userId | Owner or admin. Body: role (member or manager). Owner role is protected. |
| DELETE /teams/:teamId/members/:userId | Authorized manager or admin. Only the owner or an admin can remove a delegated manager. The owner is protected. |
| POST /teams/:teamId/invitations | Authorized manager or admin. Body: active account userId. Creates an in-app invitation record. |
| POST /teams/:teamId/requests | Signed-in user requests membership for their own account. |
| GET /teams/inbox | Signed-in user lists their invitations and requests. |
| GET /teams/:teamId/membership | Managers and admins see the team queue. Other users see only their own entries. |
| POST /teams/:teamId/membership/:itemId/decision | Invitation recipient or authorized team manager for requests. Body: status (accepted or rejected). |
| GET /tournaments | Public listings. Filters: sport, status, location, q (name contains), date (UTC, ends on or after), sort (start or updated). Signed-in owners can use mine=true. |
| GET /tournaments/:tournamentId | Public listed tournaments. Drafts and private tournaments are visible only to their organizer or an admin. |
| POST /tournaments | Organizer or admin saves a draft. |
| PUT /tournaments/:tournamentId | Organizer who owns the draft, or admin. Replaces draft configuration. |
| POST /tournaments/:tournamentId/publish | Owner organizer or admin publishes a draft before the tournament start. |
| PATCH /tournaments/:tournamentId/status | Owner organizer or admin. Body: status. Invalid lifecycle transitions are rejected. |
| POST /tournaments/:tournamentId/registrations | Signed-in applicant for an eligible public event. Body: optional note and teamId or partnerId as required by the event. |
| GET /tournaments/:tournamentId/registrations | Tournament organizer or admin. Optional status filter. |
| GET /tournaments/:tournamentId/participants | Tournament organizer or admin. Lists approved entries only. |
| GET /registrations/me | Signed-in applicant or named pair participant sees their entries. |
| GET /registrations/:registrationId | Applicant, named pair participant, owning organizer, or admin. |
| PATCH /registrations/:registrationId/decision | Owning organizer only, before start. Body: status (approved or rejected). A rejection requires reason. |
| POST /registrations/:registrationId/withdraw | Applicant withdraws before registration closes, while the entry and event are eligible. |
| PUT and GET /teams/:teamId/logo | Optional PNG local storage. Write requires team management permission. Public active team logos are readable. |
| PUT and GET /tournaments/:tournamentId/banner | Optional PNG local storage. Write requires owner organizer or admin. Private banners use the same access rules as their tournaments. |

Draft create and replace accept name, slug, description, sport, visibility (public or private), format (single_elimination, round_robin, groups_then_knockout), entryType (team, individual, pair), capacity, opens, closes, start, end, location, venue, timezone, optional rules, and config. Dates are ISO UTC timestamps, such as 2027-01-14T09:30:00Z. Team entries also require minRoster and maxRoster. Config uses the applicable fields below. Extra fields, mislabeled formats and entry types, invalid date ordering, and out-of-range values are rejected.

| Sport | Entry | Required config fields |
| --- | --- | --- |
| Cricket | team | overs, playingXI |
| Football | team | duration, extraTime, penalties |
| Badminton | individual or pair | bestOf, points |
| Basketball | team | periods, periodLength, overtime |
| Volleyball | team | bestOf, setPoints, decidingPoints |
| Esports | team or individual | title, platform, region, bestOf |

Team is indexed by owner, sport, and canonical name. TeamMembership uniquely references a team and user. TeamInvitation represents invitations and requests with one pending record per team/user. Tournament has a unique slug plus public filter indexes. TournamentRegistration uses partial unique indexes for team or participant identities while pending or approved. A transaction atomically reserves a place at submission and releases it after rejection or withdrawal. Approval rechecks active accounts and team size. Pending entries consume capacity. Pair applications require both users to have accounts, and Phase 7 does not yet add an independent partner-consent flow. Invitations do not send external messages. Private tournaments are excluded from public registrations. Fixture or bracket generation belongs to Phase 8.

Image storage is disabled by default. LOCAL_MEDIA=true enables the backend/.local-media directory only for a development backend listening on loopback and using loopback MongoDB. Files must be image/png, at most 1 MiB and 2048 pixels per side. Responses return a resource URL rather than a filesystem path. Cloudinary is not installed or configured. Provisioning and server-side credentials require explicit approval. Existing Atlas credentials remain in backend/.env and are never needed by the frontend.

## Phase 8: fixtures, scoring, standings, and real-time updates

Phase 8 adds Group, Match (with a validated sport-specific score), Standing, MatchAudit, Notification, and Announcement models. Existing Tournament records gain a generation marker, a write revision, and an optional champion reference. The implementation uses the same HTTP server, database connection, bearer sessions, and REST envelope.

### HTTP routes

Paths below start at /api/v1. Tournament, match, and notification IDs are MongoDB ObjectIds. Public tournament reads permit guests. Private, draft, or suspended records require the owning organizer or an admin under the existing tournament visibility rules. Only the owning organizer may schedule, generate, score, or publish announcements. All mutation routes use the existing request rate limit.

| Method and path | Contract |
| --- | --- |
| POST /tournaments/:tournamentId/fixtures/generate | JSON {}. Uses approved registrations in approval-record creation order with ID as the stable secondary sort. Close registration and resolve pending entries first. One generation per tournament. |
| GET /tournaments/:tournamentId/fixtures | Paginated. Optional stage, group and status filters. Returns entry display labels separately from references. |
| GET /matches/:matchId | Match, current validated score, winner reference and entry labels. |
| PATCH /matches/:matchId/schedule | scheduledAt (UTC ISO timestamp), venue and reason on reschedule. Detects same-time venue or participant overlaps within the tournament. |
| POST /matches/:matchId/actions | action is start, score, pause, resume, complete, or cancel. Score requires a sport-specific payload. Complete takes its payload or validates the saved score. Cancel requires reason. |
| GET /matches/:matchId/audit | Paginated match history. Owning organizer or admin. |
| GET /tournaments/:tournamentId/standings | Paginated with optional group. Includes sport, tie-break explanation and entry labels. |
| GET /tournaments/:tournamentId/groups | Paginated group assignments. |
| GET /tournaments/:tournamentId/bracket | Paginated knockout matches, entry labels, and optional champion reference. |
| GET /notifications | Signed-in recipient only. Page, limit, and optional unread=true. |
| PATCH /notifications/:notificationId/read | Signed-in recipient only. Body: read as a boolean. |
| GET /tournaments/:tournamentId/announcements | Paginated and governed by tournament visibility. |
| POST /tournaments/:tournamentId/announcements | Owning organizer publishes title and body for a published tournament. |

Single elimination fills slots from a stable seed order and advances byes immediately. Round robin schedules each pair once with a rotating bye for odd rosters. Group-stage formats use two groups for 4–7 entrants or four groups for 8–64 entrants. The top two resolved seeds from each group fill predetermined knockout slots. A group tie that the available statistics cannot resolve leaves its disputed seed slots empty. A played knockout winner advances once and a final winner becomes the champion. Generation is capped at 64 participants, and a generated event freezes registration withdrawals. There is no bracket reset, completed-score correction or knockout forfeit endpoint in this phase. League/group cancellation records no result and contributes no points.

### Score and ranking contracts

Pairs in payloads always use match side order. Whole points and totals are required. Progress scores do not determine winners. Match completion stores the result, audit, qualifying slots, applicable standings, and notices in the same MongoDB transaction.

| Sport | Score payload | Standings |
| --- | --- | --- |
| Cricket | innings array of side (0 or 1), runs, wickets, overs as a string such as 18.2. Configured legal-ball and wicket caps apply. A completed innings or successful chase is required. | Win 2, tie 1, loss 0. Runs and wickets for/against counts. No NRR or inferred tie-break. |
| Football | goals pair, optional minute, and optional penalties pair for a tied knockout if enabled. | Win 3, draw 1, loss 0. Goal difference, then goals scored. |
| Badminton | games array of point pairs. Win by 2 with a cap nine points above the game target. | Win 2, loss 0. Game difference, then games won. |
| Basketball | quarters array of point pairs and optional overtime array. Each overtime follows a tie. | Win 2, loss 1. Scoring difference, then points scored. |
| Volleyball | sets array of point pairs. Configured regular and deciding targets and a two-point margin apply. | Straight/non-deciding wins 3, deciding-set winners 2 and losers 1. Set difference, then sets won. |
| Esports | maps array of name, rounds pair and finished boolean. Series length is configurable. | Win 3, loss 0. Map difference, then maps won. |

### Socket.IO and notifications

Connect to the same HTTP server at the default /socket.io path. Set handshake auth.token to a current bearer access token. Browsers must use the configured CLIENT_URL origin. Reconnect with a valid token, rejoin rooms, and refetch REST state because socket events are transient. Emit tournament:join or match:join with { id } and an acknowledgement callback. The corresponding :leave events remove subscriptions. Responses include ok and a code on failure. The server revalidates access before joins and delivery. Registration status is never broadcast to public rooms.

Server events are match:score (current saved score and outcome), match:status, fixtures:updated, standings:updated, tournament:updated, tournament:announcement, and notification:new. Update messages reference tournament, match, or announcement IDs where applicable. Clients cannot write scores or results through sockets. Use REST for authorized changes. Notification records persist for organizers and relevant registered applicants or partner accounts. Socket delivery is single-process and best effort. No new service credentials, Cloudinary, email provider, external feeds, or hosted real-time service are required.

The previous running process was left in place. A read-only Atlas ping returned ok: 1, but isolated tests did not write transactions or create Phase 8 indexes on that Atlas database. A controlled restart is needed to load these new routes and initialize their indexes. Integration tests use isolated HTTP and Socket.IO servers and mocked stores. No frontend integration or schema changes to frontend mocks were made.
