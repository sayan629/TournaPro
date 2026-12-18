# TournaPro

The [final product requirements audit](FINAL_PRODUCT_AUDIT.md) records Google authentication, tournament access, verification results and remaining limitations.

TournaPro is a responsive multi-sport tournament management platform supporting Cricket, Football, Badminton, Basketball, Volleyball, Esports and Chess. Phase 10 connects the frontend to the existing Express, MongoDB Atlas and Cloudinary backend. Public production hosting awaits review and approval.

## Chess tournaments

Create a Chess tournament as an organizer and choose single elimination, round robin or Swiss. Chess accepts individual registrations only. Set the time per player, capacity, registration dates and tournament schedule. Swiss additionally requires a round count below the number of approved players.

After closing registration, generate fixtures from approved players. Open a match to schedule it, swap White and Black, or change an unscheduled pairing in Swiss or the opening knockout round. Players register through the existing tournament flow and can use the existing four-digit code to access private tournaments. Public tournaments and results remain available to spectators.

Record a White win, Black win, draw or forfeit. A knockout draw requires a separate tiebreak winner to advance. Standings show points, Buchholz, Sonneborn-Berger and win percentage. See [backend scoring and pairing rules](backend/README.md#chess-tournaments) for calculation details and limitations.

## Local development

Use Node.js 22 or newer. From the repository root, install the locked dependencies.

```powershell
npm ci
npm --prefix backend ci
```

If backend/.env does not already exist, copy backend/.env.example and configure the approved MongoDB and Cloudinary credentials and a strong random JWT secret. Preserve existing working environment files. See [backend configuration](backend/README.md) and [deployment guide](DEPLOYMENT.md).

Start each process in its own terminal.

```powershell
npm --prefix backend start
npm run dev -- --host localhost --port 5173 --strictPort
```

Open http://localhost:5173 and check http://127.0.0.1:4000/api/v1/health. Match CLIENT_URL in backend/.env to the exact frontend origin. Vite proxies /api and /socket.io in development and local production preview.

Registration assigns the Player role. A trusted operator may bootstrap the first administrator after the intended account has been registered, using the CLI described in backend/README.md. Administrators can assign manager and organizer roles through the administration workspace. Users cannot elevate their own role. Valid sessions restore through /auth/me, and expired or revoked sessions require sign-in. A registered account can copy its account ID from My Profile for team invitations and pair registration.

### Google sign-in and tournament access codes

Google is the primary sign-in option. Existing password accounts retain their migration sign-in and recovery flow. Sign in with the existing password and use **Link Google account** in Settings to link a matching verified Google email. Google sessions use the same revocable TournaPro JWT and retain existing permissions.

Configure a Google OAuth Web application client with the authorized origin http://localhost:5173 and exact callback http://localhost:5173/auth/google/callback. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env. Only the backend exchanges authorization codes and verifies Google identity tokens. A real Google sign-in and linked account were verified against Atlas. Google profile photos are delivered through the same-origin user image endpoint, with initials available if an image cannot be loaded.

Publishing a tournament automatically reserves a four-digit code. Organizers can view, copy, revoke or regenerate it from tournament management. Administrators can manage codes from tournament moderation. Google-authenticated players can redeem a code in **Join Tournament** on the dashboard and view the tournament's real fixtures, results, standings, bracket, participants and announcements. A private tournament requires a valid access grant. Public tournament visibility remains governed by its existing public status. Redemption grants viewing access and is separate from competitive registration. Revocation, regeneration and suspension invalidate old grants.

## Production build preview

```powershell
npm run build
npm run preview -- --host localhost --port 5173 --strictPort
```

Keep the backend running and stop any existing frontend process on port 5173 first. The development demo remains available by setting VITE_DEMO_MODE=true in .env.local and starting Vite in dev mode. Production builds use the real API. Failed API requests display feedback and permit retry.

## Architecture and verification

- React/Vite/Tailwind and React Router provide the frontend. The original Stitch reference directory, branding, reusable components and theme remain in place.
- src/live contains connected screens. src/api.js and src/account/session.js provide the authenticated REST client and session lifecycle. Socket.IO invalidates authoritative server data after authorized events and reconnects. Viewers without a session or connection receive a 30-second REST refresh.
- Express owns permissions, persistence, fixture generation, score validation, standings, progression, notifications and moderation. Mongoose persists data in Atlas. Express uploads validated PNGs to Cloudinary and stores the relevant asset identifiers.

```powershell
npm run lint
npm test
npm --prefix backend test
npm --prefix backend run check
npm run build
```

The production-build browser integration runner is opt-in and requires Microsoft Edge, an authorized Atlas connection and working Cloudinary credentials.

```powershell
npm run build
$env:TOURNAPRO_LIVE_VERIFY='isolated-collections'
node --env-file=backend/.env backend/scripts/verify-phase10.mjs
```

The runner uses a uniquely prefixed Atlas namespace and temporary provider assets. It verifies player, manager, organizer, spectator and administrator workflows, all six score-entry formats, actual image uploads, Socket.IO result delivery, report/audit persistence, API-failure retry and logout. It captures 42 screenshots across 14 screens at widths of 1440, 768 and 390 pixels in review/phase-10. It uses fictional accounts and attempts to remove its own test collections and images. Normal application records are untouched.

The final isolated browser run passed with no horizontal page overflow. Final verification passed 34 frontend tests, 45 backend tests, frontend lint, backend syntax checks and the production build. Production dependency audits found zero reported vulnerabilities in the frontend and backend. The restarted local backend reports healthy with Atlas connected, and the local production preview passed protected-route, keyboard-focus and empty-catalog checks at all three requested widths.

The Phase 10 addendum increased the backend suite to 51 tests. The updated isolated browser runner verifies code issuance, redemption, revocation, regeneration and lockout, alongside the original six sport journeys. An additional focused check verifies the unique code index and access in every sport, organizer code display, mobile leading-zero redemption and private Socket.IO room access. Run it after building the frontend with:

```powershell
$env:TOURNAPRO_LIVE_VERIFY='isolated-collections'
node --env-file=backend/.env backend/scripts/verify-access-codes.mjs
```

The code tests use isolated accounts and application-issued test Google-method sessions. A real Google OAuth exchange is verified separately through the configured login flow.

See [implementation progress](IMPLEMENTATION_PLAN.md) for phase status and [deployment readiness](DEPLOYMENT.md) for environment prerequisites and known limitations.

## Historical phase reports

These reports describe the application at each earlier approval checkpoint. Current operation and configuration follow the instructions above.

## Phase 1 report

Created React/Vite application, Tailwind Vite integration, shared responsive shell, planned-area routes, centralized styles/tokens, buttons, inputs, cards, native dialog modal, table, badges, loader and feedback components, API client, test setup, environment example, and browser review script. package-lock.json records dependencies. PRD.md preserves the supplied requirements.

Validation: lint passed; 3 route/navigation tests passed; production build passed. Edge reviewed at 1440, 768 and 390px; screenshots in review/. Browser checks found no page overflow and verified mobile menu navigation. Dialog uses native browser focus management and Escape handling. jsdom dialog methods are stubbed in tests.

Known limitations: all product routes are placeholders; no real account, data, registration or competition operations. Final branding is deferred. Production hosting must provide SPA fallback to index.html. UI controls are previews only. No Phase 2 work started.

Remaining work: user review and explicit Phase 2 approval.

## Phase 1 follow-up verification

Read PRD.md completely and inspected the existing project before changes. No additional dependencies introduced.

Created: src/tokens.css, src/components.test.jsx.
Modified: src/App.css (token import, focus token, error/empty/skeleton/dialog styles), src/components.jsx (error styling, EmptyState, Skeleton), README.md (this report). Regenerated: review/workspace-1440.png, review/workspace-768.png, review/workspace-390.png.

Commands: npm run lint (passed, no diagnostics); npm test (7 tests passed across 2 files); npm run build (passed); node scripts/review.mjs (passed). Desktop 1440px, tablet 768px, mobile 390px screenshots reviewed; no horizontal page overflow; mobile menu navigation verified. Existing Phase 1 setup files are listed above and remain in place.

Known limitations: native dialog focus/Escape behavior relies on browser support and is not covered by jsdom focus tests. API client remains an unused integration placeholder. Authentication, role guards, product workflows, backend and database remain deferred to their PRD phases. Final branding remains provisional.

STOP: Phase 1 only. Await explicit approval before starting Phase 2.

## Phase 2 completion

Phase 1 was approved and Phase 2 is ready for review. The PRD roadmap governs this work because IMPLEMENTATION_PLAN.md was absent.

Open /login, /register, or /forgot-password to try the account preview. Sign in with a fictional email and any password of at least eight characters. The sign-in form lets reviewers preview Player, Team Manager, Organizer, and Platform Administrator sessions. Sign out to return to the Guest / Spectator state. Registration previews the three non-admin account types.

The Stitch exports 4_login, 5_registration, and 6_forgot_password supplied the centered authentication cards, fields, feedback patterns, and brand mark. The design-system document supplied the colors, typography, and motion. The 7_player_dashboard, 11_organizer_dashboard variants, and 23_admin_dashboard informed the authenticated sidebar and dashboard shells. Profile, profile editing, account settings, and the new-password form adapt these patterns because dedicated exports were unavailable. The design directory was preserved.

Created public/account-mark.svg, src/account/AuthScreen.jsx, src/account/AccountPages.jsx, src/account/account.css, src/account/roles.js, src/account/account.test.jsx, and scripts/review-account.mjs. Modified src/App.jsx and this README. Generated 21 Phase 2 review images in review/phase-2 and refreshed the three Phase 1 review images. No dependencies were added.

npm run lint completed without diagnostics. npm test passed 10 tests. npm run build passed. The Phase 2 and Phase 1 Edge review scripts passed at 1440, 768, and 390 pixels. The review checked page overflow, role navigation, recovery confirmation, password visibility, local avatar selection, profile saving, settings feedback, sign-out, and reduced-motion behavior. Run the browser checks with the dev server and Microsoft Edge using node scripts/review-account.mjs and node scripts/review.mjs.

Demo sessions, profile photos, and preferences reset on reload. Preferences are local UI state. Recovery demonstrates the forms without delivering email or changing a stored credential. Google OAuth is deferred under the PRD. The typefaces follow the export using Google Fonts with system fallbacks.

Phase 3 requires explicit user approval.

## Phase 3 completion

The public landing page is at /. The tournament catalog is at /tournaments and each event has a public URL under /tournaments/:slug. Sign in with a fictional email and a demo password to open /dashboard. The original foundation preview remains at /workspace.

Phase 3 uses the Stitch landing desktop and mobile, tournament discovery, public tournament details, and player dashboard exports. Four reference images are served as optimized WebP files. The source export directory is preserved.

Discovery supports URL-based name search, sport, status, location and date filters, start date, upcoming and recently updated ordering, pagination, and an empty state. Public detail pages expose tournament information, a share link, and available seeded fixtures, results, standings, participants, and rules. The player dashboard reuses tournament cards and shows sample fixtures and results. Events and session information are frontend demo data. Registration operations, authoritative standings, and live feeds remain in their PRD phases.

Created the discovery components, styles, seeded catalog, WebP assets and tests in src/discovery, plus scripts/review-discovery.mjs. Updated src/App.jsx, src/App.test.jsx, scripts/review.mjs and this report. No dependencies were added. Local screenshots are generated under review/phase-3.

Checks include npm run lint, npm test, npm run build and Edge browser runs for Phase 1, Phase 2 and Phase 3 at 1440, 768 and 390 pixels. The Phase 3 browser run covers public routes, search and pagination, fixture and standings content, demo sign-in, dashboard navigation, horizontal overflow and reduced motion.

Phase 4 requires explicit user approval.

## Phase 4 completion

Teams and tournament management use the supplied Stitch references 8 My Teams, 9 Team Details, 10 Create/Edit Team, 11 Organizer Dashboard (desktop, tablet, and mobile), 12 Tournament Management, 13 Create Tournament Wizard, and 14 Registration Requests. The implementation reuses the account shell, dark navy surfaces, lime actions, Space Grotesk and Manrope, responsive cards, and shared form controls. The source design directory is preserved.

Use /login with any fictional password of at least eight characters. Choose the Team Manager role with manager@example.com for seeded team ownership, Player with player@example.com for seeded invitations, or Tournament Organizer with organizer@example.com for seeded tournaments and their review queues. My Teams supports local crest previews, team creation and editing, roster changes, invitations, and membership requests. The organizer workspace supports tournament drafts, all six sport configurations, public and private visibility, publication and lifecycle controls. Public tournament details link to team, individual, or pair registration as eligible. My Registrations shows decisions and permits withdrawal within the demo registration window. Organizer review covers roster inspection, capacity, approvals, rejection reasons, and approved participants.

The preview uses a fixed demo date of 17 December 2026 for consistent registration-window checks. Changes survive role changes in the same app instance and reset when the page reloads. Upload previews stay local, invitations send no messages, and role checks are UI-only. No external API, new service, dependency, or credentials were required. GitHub used the already configured origin and was authorized for the requested pushes. Cloudinary and email delivery were not requested or configured for this phase.

Verification commands: npm run lint, npm test, npm run build, node scripts/review-management.mjs, node scripts/review.mjs, node scripts/review-account.mjs, and node scripts/review-discovery.mjs. Browser captures are local in review/phase-4. The implementation lives in src/management with routing and entry points in App.jsx, account navigation, and public discovery and details. Phase 5 requires explicit user approval.

## Phase 5 completion

The Phase 5 UI follows Stitch exports 15 fixture management, 16 knockout bracket and mobile, 17 match centre and mobile, 18 league standings, 19 player statistics, 20 tournament analytics, 21 notifications, 22 announcements, and 23–25 administration, user management, and tournament moderation. The source exports and existing styling remain in place.

- Public routes include /fixtures, /matches, /bracket, /standings, /statistics, and /announcements. Fixture filters cover tournament, sport, round, group, date, and status. Match details show venue-local time, schedule notes, and the appropriate scoreboard.
- Sign in as organizer@example.com with the Tournament Organizer demo role to schedule, reschedule, cancel, publish and correct demo scores, and post announcements. Six score-entry models validate their own inning, period, game, set, or map rules.
- The Valorant demo bracket links its first quarter-final to the match score, then lets the organizer preview advancement in remaining rounds. Standings derive from seeded results and confirmed scores, with group rankings, example qualifying positions, and sport-specific tie-break explanations. Player and team metrics are labeled as seeded samples.
- Notifications are scoped to the demo account where applicable and track read state. Sign in as admin@example.com with the Platform Administrator demo role for /admin, user suspension, tournament visibility controls, report decisions, and the audit log.

All changes are local to the current browser session and reset on reload. Scoring and administration demonstrate UI behavior rather than authoritative competition or access control. The bracket is one seeded eight-entry example. Shared standings surface confirmed fixture results and preloaded sample history; cricket NRR is omitted because complete innings data is unavailable. Fixture conflict checks compare venue-local start times, so they do not model venue duration or cross-timezone overlaps.

Verification uses lint, the full Vitest suite, the Vite production build, and Edge scripts for Phases 1–5 at 1440, 768, and 390 pixels. Run the Phase 5 browser review with node scripts/review-competition.mjs while Vite is running. Review images are generated locally in review/phase-5.

No new dependencies, APIs, accounts, or credentials were needed. The existing authorized GitHub remote was used for synchronization. Phase 6 awaits explicit approval. See IMPLEMENTATION_PLAN.md for phase progress.

Phase 5 file inventory: added src/competition (fixtures, scoring, standings, bracket, statistics, styles, and tests), src/communications (notifications, announcements, demo data, and tests), src/admin (administration, demo data, and tests), scripts/review-competition.mjs, and IMPLEMENTATION_PLAN.md. Updated src/App.jsx, src/account/AccountPages.jsx, src/account/AuthScreen.jsx, src/discovery/Landing.jsx, src/discovery/PlayerDashboard.jsx, src/discovery/PublicLayout.jsx, src/discovery/TournamentDetails.jsx, src/management/TournamentManagement.jsx, and README.md.

## Phase 6 completion

The backend is in backend/ and serves the /api/v1 information, health, email/password authentication, and recovery endpoints. The frontend remains on its approved mock workflows. MongoDB Atlas is supported through MONGODB_URI and remains unconfigured. Local and isolated test options, authentication contracts, environment variables, and security trade-offs are documented in backend/README.md.

The Phase 6 backend tests use an isolated store and real HTTP, bcrypt, and JWT operations. No external email, OAuth, or paid service was configured. Review Phase 6 before authorizing Phase 7.

## Phase 7 completion

Teams, tournament lifecycle, all six sports, and capacity-aware registration APIs are in backend/src/competition. The backend README documents endpoints, roles, storage configuration and data constraints. The frontend remains on mock workflows. Cloudinary is unconfigured and PNG storage is optional for isolated loopback development.

## Phase 8 completion

The backend now generates approved-entry fixtures, validates and records six sports, advances knockout winners, builds group and league standings, and delivers authenticated Socket.IO updates and in-app announcements and notices. See backend/README.md for REST and Socket.IO contracts and scoring rules. The current Atlas connection was verified with a read-only ping. Phase 8 writes and transaction behavior were tested using isolated mocks. Phase 9 awaits explicit approval.

## Phase 9 completion

The backend now has administrator management, report and moderation APIs, persistent audit logs, an optional first-admin bootstrap CLI, and stronger request and image validation. Cloudinary extends the existing media provider for logos, banners and avatars; existing local PNG records remain supported. The provider and API contracts, credential setup, and isolated Atlas/Cloudinary verification are documented in backend/README.md. Full frontend integration remains Phase 10, subject to explicit approval.
