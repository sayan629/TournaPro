# TournaPro

Phase 1 frontend foundation. Product source of truth: PRD.md. Phases 2–10 require explicit approval before work begins.

## Run

npm install
npm run dev

## Verify

npm run lint
npm test
npm run build
node scripts/review.mjs (requires the dev server and Microsoft Edge)

Copy .env.example to .env.local to configure VITE_API_BASE_URL. Only public frontend configuration belongs here. The API client is unused until integration; no backend, database, or authentication is implemented.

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
