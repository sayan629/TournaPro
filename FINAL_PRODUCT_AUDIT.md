# Final product requirements audit

## Google authentication

Implemented and configured locally. The frontend provides Continue with Google on login and registration, account type selection on registration, and linking in Settings. Email/password login and recovery endpoints remain available for migration.

The backend uses authorization code exchange with PKCE, signed state and nonce, verifies the Google ID token and verified email, and issues revocable TournaPro sessions. Existing password accounts require an authenticated matching account to link. Google login cannot assign administrator privileges.

The running local OAuth start endpoint returned a Google authorization URL with state, nonce and S256 PKCE. A prior real local Google sign-in was recorded in the database security audit. The current audit confirmed that record and a linked account without disclosing identity or credentials. A fresh interactive Google consent was not performed during this audit.

The configured local callback is `http://localhost:5173/auth/google/callback` with authorized origin `http://localhost:5173`. Both backend credential variables are configured locally. For a future deployment, register the exact HTTPS origin and callback in the Google Cloud Web application client and set `CLIENT_URL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the server. No public deployment was performed.

## Tournament codes

Publication reserves a tournament-wide code in the same transaction. A unique database index protects the keyed hash, and a cryptographically random seed allows authorized owners to retrieve the code without storing it in plaintext. Codes preserve leading zeros. Repeated publication is rejected. Revocation and regeneration invalidate earlier grants and are audited.

The approved Google-session requirement remains enforced. Redemption requires an authenticated Google session, with per-user and per-IP rate limits. Limits currently live in process memory and reset on restart; a multi-instance deployment needs a shared rate-limit store. Four-digit codes have a small search space and are an access convenience, not authentication.

Organizer access is in tournament management. Players redeem through Join Tournament on the dashboard and can reopen it from Accessible tournaments. The API gates private overview, participants, fixtures, matches, bracket, standings, statistics, announcements and socket rooms. Private registration now accepts a valid current grant and serializes against revocation.

## API surface

All paths below are relative to `/api/v1`.

| Endpoint | Purpose |
| --- | --- |
| `GET /auth/google/start`, `POST /auth/google/complete` | Google OAuth flow |
| `POST /auth/login`, `POST /auth/register`, `GET /auth/me` | Password migration and session |
| `POST /tournaments/:id/publish` | Publish and reserve code |
| `GET /tournaments/:id/access-code` | Owner or admin retrieves code |
| `POST /tournaments/:id/access-code` | Authorized revoke or regenerate |
| `POST /tournament-access/redeem`, `GET /tournament-access/mine` | Google-session redemption and accessible list |
| `GET /tournaments/:id` | Overview |
| `GET /tournaments/:id/participant-labels`, `/fixtures`, `/bracket`, `/standings`, `/statistics`, `/announcements` | Visibility-checked competition data |
| `POST /tournaments/:id/registrations`, `PATCH /registrations/:id/decision` | Registration and organizer review |
| `POST /tournaments/:id/fixtures/generate`, `POST /matches/:id/actions` | Fixture generation and scoring |

Statistics aggregate completed scorecards for tournament entries. Team and pair scores do not establish individual contributions, so individual statistics for those entries remain unavailable. Public spectators receive public tournament data and cannot score matches.

## Verification

Frontend lint, backend syntax checks, production build, 38 frontend tests and 59 backend tests passed. The isolated Atlas code verifier covered six sports, unique indexes, leading zeros, organizer code display, mobile redemption, and revocation. The isolated final-audit runner verified private registrations and approvals, group standings, knockout advancement, completed results and statistics across all six sports. Its focused esports run also verified public spectator access and denied unauthenticated scoring.

The verification runners create uniquely prefixed collections and remove only those collections afterward. Google-method test sessions exercise application authorization and do not replace interactive Google consent. No production tournament was created. The production database had zero published public tournaments when checked.

The final-audit runner runs two isolated batches to respect the normal code-attempt limits. The complete command passed with exit code 0. The test-only sessions last one hour to accommodate rate-limit waits.

The local OAuth start and health endpoints were checked during this audit. The real sign-in evidence is from the earlier successful local sign-in recorded in the security audit. Email delivery remains unconfigured. Public hosting and a production OAuth domain remain unconfigured pending approval.
