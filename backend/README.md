# TournaPro backend

Express serves /api/v1, Mongoose manages MongoDB models and indexes, and bcrypt and JWT handle email/password authentication. The default Vite frontend uses this backend. Local setup and production preview instructions are in the root README. Production topology and environment details are in DEPLOYMENT.md.

## Phase 10 API integration

The original phase-specific contracts below remain applicable, with these additional endpoints and fields.

| Method and route (under /api/v1) | Access and behavior |
| --- | --- |
| PATCH /auth/me | Authenticated own account. Accepts optional fullName, location, bio and boolean updates. At least one field is required. Returns the updated user. Role, email and credential fields cannot be assigned. |
| GET /users/:userId/profile | Active public member profile with id, fullName and avatarUrl only. |
| GET /teams/mine | Authenticated paginated active teams in which the account has membership. Items include membershipRole. |
| GET /teams/:teamId/roster | Existing roster access rules. Items additionally include a display name. |
| GET /registrations/me, GET /tournaments/:tournamentId/registrations, GET /tournaments/:tournamentId/participants | Existing applicant/organizer authorization and paging. Add tournamentName, entryLabel and participantNames. |
| GET /tournaments/:tournamentId/participant-labels | Paginated approved participant display names and public team/player references. Private tournaments follow tournament access authorization. |
| GET /tournaments/:tournamentId/fixtures | Additional round (integer 1–256) and date (UTC timestamp for a 24-hour interval) filters. Existing stage/group/status/paging remain. |

GET /auth/me includes the profile fields location, bio and updates. Existing accounts receive empty text and the default preference. Direct uploads remain raw PNG with the original size, dimension and authorization checks. The frontend previews selected files and reports network upload progress.

Socket.IO uses the current bearer token. The client joins the selected tournament or match room through the server-acknowledged join event. Match/status, fixtures, standings, announcement and notification events invalidate relevant REST data. The client cleans up listeners, leaves rooms on unmount, refetches on connection and retains a 30-second REST refresh fallback. Protected changes always use REST.

The production reverse-proxy option TRUST_PROXY_LOOPBACK is false by default. Enable it only for a same-host reverse proxy forwarding through a loopback-only Express listener and replacing the incoming forwarded-address header. Configuration rejects enabling it for a non-loopback listener.

The opt-in browser journey runner is backend/scripts/verify-phase10.mjs. Build the frontend first, set the live verification opt-in as shown in the root README and run it with the backend environment file. It tests the compiled production application in Edge against isolated real Atlas/Cloudinary data. Screenshots and generated test output are ignored by Git. Public deployment requires hosting approval.

The sections below retain the preceding API contracts and verification history.

### Phase 10 addendum API contracts

| Method and route (under /api/v1) | Access and behavior |
| --- | --- |
| GET /auth/google/start | Creates a short-lived signed OAuth flow cookie and returns a Google authorization URL. Requires configured backend Google credentials. |
| POST /auth/google/complete | Accepts code and state, exchanges the code server-side with PKCE, validates the Google ID token, issuer, audience, expiry, nonce and verified email. Optional existing bearer session permits linking only a matching account. Returns the normal revocable TournaPro session. |
| GET /tournaments/:id/access-code | Organizer owner or administrator. Returns status and the four-digit code when active. Cache disabled. |
| POST /tournaments/:id/access-code | Organizer owner or administrator. Body action is revoke or regenerate. Audits the action and invalidates prior code grants. |
| POST /tournament-access/redeem | Google-authenticated session only. Body code is a string containing exactly four ASCII digits. Returns the matched published, active tournament summary and records a generation-bound grant. |
| GET /tournament-access/mine | Google-authenticated session. Returns the currently valid redeemed tournament summaries (up to 500 grants). |

Google sign-in requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env. The authorized callback is CLIENT_URL/auth/google/callback. Existing accounts are linked only after an authenticated session for the same verified email, protecting privileged roles from an email-only account takeover. New users receive the default Player role. Google-only accounts have no password hash, and password reset remains available for legacy password accounts. Google sessions record their authentication method in a signed token, which is enforced for code redemption and private code-granted access.

Real Google sign-in was verified using the configured local credentials. Google account photos are served through GET /users/:id/avatar using the saved Google image URL, with strictly allowlisted Google image hosts, HTTPS, no redirects and a bounded image response. Existing uploaded avatars retain their original Cloudinary or local storage behavior.

Each publication reserves a unique keyed code hash within the publication transaction. A random seed and a keyed derivation permit the authorized organizer to retrieve the original code while storing no plaintext code. A unique sparse MongoDB index prevents duplicate active reservations. Collisions retry the transaction. Set TOURNAMENT_CODE_SECRET to a stable independent secret of at least 32 bytes, or use the existing JWT secret fallback. Rotating this key requires issuing replacement codes. Existing active published tournaments are backfilled at startup without reissuing revoked codes.

Redemption limits are five attempts per authenticated user and twenty per IP in a 15-minute window, with an identical unavailable-code response for wrong, unknown and inactive codes. Limits are process-local, consistent with the existing single-process deployment. A code is an access convenience and grants no organizer roles or competitive entry. Revocation and regeneration invalidate grants by generation, and suspension, completion, cancellation or archival revoke the active code. Public tournaments retain ordinary public visibility; private reads and Socket.IO subscriptions recheck the grant. A resumed tournament requires an authorized new code generation.

The isolated Atlas verifier backend/scripts/verify-access-codes.mjs checks six sports, unique indexed reservations, leading-zero redemption, organizer code display, mobile dashboard entry and automatic suspension revocation. The updated Phase 10 browser runner also checks the invalid/revoked code response, repeated publish and temporary lockout, alongside scoring and standings. Both use isolated application test sessions; actual Google consent requires a real account sign-in.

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

Registration requires a name of 2–100 characters and a password of at least 6 characters and at most 72 UTF-8 bytes. Password reset uses the same password minimum. Email canonicalization trims whitespace and lowercases the address. New accounts may select player, team_manager, or organizer through email or Google registration. The default is player. Administrator accounts must be assigned through authorized administration. Signing in with Google never changes an existing account's role. There is no public role mutation endpoint.

Authenticated users can delete their account with `DELETE /api/v1/auth/me` using `{"confirmation":"DELETE","password":"..."}`. Google sessions must be less than 10 minutes old and omit the password. Deletion revokes sessions, removes credentials and profile information, and retains an anonymized user reference for historical records. The last active administrator cannot delete their account. Profile image cleanup is attempted after the database transaction and failures are logged for operational follow-up.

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

## Phase 9: administration, moderation and hardening

All /api/v1/admin routes require the current database-backed admin role. Public reports are submitted by signed-in accounts and are scoped to the reporter for reads. The AuditLog records administrative changes, report transitions, media replacement, and successful login/logout events. Administrative mutations and their audit records commit in one transaction. Login/logout audit records are best effort so an audit outage cannot undo a revoked session. No endpoint edits or deletes audit entries.

| Method and route (under /api/v1) | Access and behavior |
| --- | --- |
| GET /admin/overview | Platform totals for users, active users, active teams, tournaments, entries, matches and open reports. |
| GET /admin/users | Paginated with q (name/email), role and status filters. |
| GET /admin/users/:userId | Account detail without password/session/reset fields. |
| PATCH /admin/users/:userId | role and/or status plus reason. Revokes existing sessions after a change. Self-changes and removal of the final active admin are blocked. |
| GET /admin/tournaments | Paginated; q, sport, status filters. |
| PATCH /admin/tournaments/:tournamentId/moderation | action (approve, reject, suspend, cancel) and reason. Final history is protected. A suspended tournament can be restored through moderation. |
| GET /admin/teams | Paginated; q, sport, active filters. |
| PATCH /admin/teams/:teamId/moderation | action (suspend or restore) and reason. Suspension preserves entries; new operations requiring an active team are blocked. |
| POST /reports | Signed-in reporter. targetType (user/team/tournament), targetId, category and description. One open report per reporter and target. |
| GET /reports/me, GET /reports/:reportId | Reporter sees own status and report content only. No private notes. |
| GET /admin/reports | Paginated by status, category and targetType. Includes the private decision note. |
| PATCH /admin/reports/:reportId | status and note. Pending can move to under_review, resolved or dismissed. Under-review can move to resolved or dismissed. Decisions and notes are audited. |
| GET /admin/audit | Paginated by actor, targetId, targetType and action. Read only. |

Report categories are harassment, spam, inappropriate_content, fraud, rules_violation, and other. Report queues and audit records use compound indexes. A serialized administrator write lock protects privilege changes against competing transactions. User role/status is read from the database, rather than accepted from a request. To assign the first active administrator, register the intended account and run npm run admin:bootstrap -- registered-email --confirm-bootstrap from backend as a trusted operator. The command refuses when any active admin already exists and writes an audit record. It is not a public endpoint.

### Cloudinary configuration and local migration

Create a Cloudinary Image and Video API account at https://cloudinary.com/users/register_free. The API Keys page in Console > Settings contains Cloud Name, API Key and API Secret. Cloudinary's free plan currently includes 25 monthly credits for storage, delivery and transformations. Paid plans are optional. Keep the secret in backend/.env or a deployment secret manager.

Set MEDIA_PROVIDER=cloudinary in backend/.env and set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET. Production defaults to cloudinary, development defaults to disabled unless a provider is selected. For legacy local development, use MEDIA_PROVIDER=local with loopback MongoDB and a loopback HTTP listener. LOCAL_MEDIA=true remains supported if MEDIA_PROVIDER is absent. The existing local files and keys remain readable when present on the backend. No migration or automatic deletion of existing local files is performed.

PUT/GET /teams/:teamId/logo and /tournaments/:tournamentId/banner and PUT/GET /users/:userId/avatar accept/return images. Upload requires image/png, at most 1 MiB and 2048 pixels per side. PNG signature, dimensions, chunk boundaries and checksums are validated. Team management permission and tournament ownership/admin permission are enforced. Avatar replacement requires the account owner. The upload uses Express and the server-side Cloudinary SDK, never a browser credential. MongoDB stores provider, publicId, secureUrl and deliveryType. Public assets use secure CDN URLs; protected tournament banners are delivered through the authorized backend route with signed provider retrieval. Replacement uses unique asset identifiers plus an atomic database reference update. A failed transaction cleans the new asset unless the commit outcome is unknown. After a successful commit the old asset is removed best-effort. A cleanup failure may leave an orphan asset for later operational review.

### Hardening and live verification

Request processing rejects unapproved browser origins, applies Helmet and a general per-process 300 requests/minute limit in addition to authentication, mutation and upload limits. Uploads reject compressed request encoding. Model validation failures return sanitized 400 responses. Media replacement and administrative decisions are audited. The existing JWT expiry, database session revocation, password reset hashing, exact input fields, and Socket.IO session/room revalidation are retained. Rate limits are process-local and require a shared store if scaled horizontally. Completed match score corrections and a moderation appeal workflow are outside the existing API contract.

A live verification runner is available in backend/scripts/verify-phase9.mjs. Run it from the repository root only with TOURNAPRO_LIVE_VERIFY set to isolated or isolated-collections and Node's --env-file=backend/.env option. The first mode uses a new database; the second uses uniquely prefixed collections in the configured database when a new database is not permitted. Both modes create only fictional test records, run an isolated loopback HTTP process, and clean up their own temporary Cloudinary assets. The test collections remain isolated for review; the script never deletes ordinary business records. Do not run this check against any account or database without prior authorization.

Phase 9 live verification used uniquely prefixed test collections after the attempt to initialize a separate test database was rejected. It verified actual authenticated avatar upload and replacement, storage of secure URL and public ID, retrieval and old-asset deletion; concurrent registration capacity, approvals, fixture generation, recorded results and standings; and report resolution with audit persistence. Existing tournament and user records were not touched.

The final isolated rerun also verified administrator role changes and old session revocation; team suspension/restoration; tournament suspension/restoration; successful team-logo and private-banner uploads, stored public identifiers, image retrieval, and denial of anonymous access to private banners. Temporary uploaded assets were removed. The live verifier returned success for both Cloudinary and Atlas transaction checks.

The current local backend was restarted after selecting MEDIA_PROVIDER=cloudinary. Port 4000 returned healthy/connected, public team and tournament lists returned 200, and anonymous admin access returned 401. Final verification passed 43 backend tests, 32 frontend tests, lint, backend syntax checks, the live verification script syntax check, and the frontend production build.
## Chess tournaments

Chess uses individual registrations and supports single elimination, single round robin and Swiss. The configured minutes value describes time per player. Swiss rounds must be fewer than the approved player count, with a maximum of 64 players.

Match sides are ordered White, Black. Scores submitted through POST /matches/:matchId/actions use `{result: "white" | "black" | "draw" | "forfeit"}`. For a forfeit include `forfeitSide` with the forfeiting colour. A knockout draw requires `tiebreakWinner` for advancement. The recorded game remains a draw for scoring and statistics.

PATCH /matches/:matchId/chess-colours swaps colours for a scheduled match. PATCH /matches/:matchId/chess-pairing accepts `otherMatchId`, `side` and `otherSide` (0 for White, 1 for Black). It swaps players between two unscheduled matches in the same Swiss round or opening knockout round. Repeated opponents and duplicate players are rejected. Round-robin pairings remain fixed. Both endpoints require the tournament organizer and write audit records.

Wins and forfeits award 1 point, draws 0.5 and losses 0. A Swiss bye awards 1 point without a played game or opponent. Knockout byes advance without points. Buchholz sums opponents' current points for recorded games. Sonneborn-Berger sums each opponent's points multiplied by the score earned against them. Byes have no opponent contribution. Rankings use points, Buchholz, Sonneborn-Berger, wins and then registration ID for a deterministic final tie-break. Win percentage is wins divided by played games, excluding byes. Forfeits count as played results.

Swiss generates the next round when every match in the current round is resolved. Pairing favors adjacent standings, avoids rematches and repeated byes, and balances colours where possible. It uses bounded backtracking and is not a certified FIDE pairing engine. If no valid pairing is found, the final result transaction is rejected. Recovery from an exhausted pairing graph currently requires operator intervention. Choose a conservative round count and review pairings before play. No external chess service is used.
