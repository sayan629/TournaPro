
 
TournaPro --- Product Requirements Document (PRD)
Version: 1.0
Status: Approved product direction; ready for Phase 1
Product: TournaPro --- Multi-Sport Tournament Management Platform
1. Product Overview
TournaPro is a responsive web application for creating, organizing,
participating in, and following sports tournaments. It supports Cricket,
Football, Badminton, Basketball, Volleyball, Esports, and Chess through one
shared platform with sport-specific configuration, match scoring, and
standings.

The initial release is a web application. The MVP is free to use and
does not require payment processing.
2. Product Vision and Goals
Make tournament operations easier and more transparent by bringing
tournament creation, registrations, fixtures, scheduling, results,
standings, and public tournament information into one platform.

Goals: - Enable organizers to create and manage tournaments. - Enable
teams and individual participants to register. - Generate fixtures for
supported tournament formats. - Record and publish sport-aware match
results. - Calculate standings and tournament progression. - Let
spectators follow public tournaments without signing in. - Provide
role-based dashboards and responsive experiences.
3. Supported Sports
1. Cricket
2. Football
3. Badminton
4. Basketball
5. Volleyball
6. Esports
7. Chess
Use a common tournament and match architecture with sport-specific
configuration and scoring modules. Do not build disconnected systems
or apply identical scoring rules to every sport.
3.1 Cricket
- Team-based competitions.
- Configurable overs per innings and roster/playing-XI limits.
- MVP score entry records innings totals, runs, wickets, overs, and
  result.
- Support scheduled, live, completed, abandoned, and no-result states.
- Ball-by-ball scoring is outside the MVP.
- Net Run Rate is shown only when sufficient innings data and
  validated calculations are available.
3.2 Football
- Team-based competitions.
- Goal scores, match duration, optional extra time, and penalty
  shootout result.
- Win/draw/loss standings, goals for/against, and goal difference.
- Optional yellow/red card match events.
3.3 Badminton
- Singles and doubles event types.
- Individual or pair entries.
- Configurable best-of-three game structure.
- Per-game scores, match winner, and bracket progression.
3.4 Basketball
- Team-based competitions.
- Configurable periods/quarters and duration.
- Per-period and total scores.
- Overtime support and win/loss standings.
- Optional player points and fouls statistics.
3.5 Volleyball
- Team-based competitions.
- Best-of-three or best-of-five match configuration.
- Per-set scores and match winner.
- Explicit validation of deciding-set rules.
3.6 Esports
- Individual or team-based competitions according to game
  configuration.
- Organizer-defined game title, platform, region, and rules.
- Best-of-one, best-of-three, or best-of-five series.
- Map/game-level result entry and winner progression.
- No external game API integration in the MVP.
3.7 Chess
- Individual players only, with White and Black assigned per match.
- Support single elimination, round robin and Swiss tournaments.
- Configure time per player, capacity, registration window, dates and Swiss round count.
- Record White wins, Black wins, draws and forfeits. A knockout draw requires an explicit tiebreak winner for advancement.
- Award one point for a win, half a point for a draw and zero for a loss.
- Provide standings, Buchholz and Sonneborn-Berger, player statistics, champion, scheduling and public spectator views.
- Include Chess in tournament access codes, notifications and real-time updates.
4. Tournament Formats
Support these formats where compatible with the sport and event type:
- Single elimination / knockout: Loser is eliminated; winners
  advance; handle byes; optional third-place match.
- Round robin / league: Single or double round robin; generate
  fixtures and calculate standings.
- Group stage followed by knockout: Create groups, generate group
  fixtures, calculate group standings, qualify configured
  participants, and generate knockout brackets.
- Swiss for Chess: Generate each round from current standings, avoid repeat opponents and repeat byes, and assign White and Black.
Only offer compatible formats for the selected sport/event type.
Standings and tie-break calculations must be sport-aware, configurable
where appropriate, and covered by tests.
5. User Roles and Permissions
Guest / Spectator
- Browse and search published public tournaments.
- Filter by sport, status, date, and location where available.
- View public tournament details, teams, fixtures, results, brackets,
  and standings.
- Share public tournament pages.
Registered User / Player
- Register, sign in, sign out, and manage profile.
- View team memberships, invitations, fixtures, and results.
- Maintain player-facing profile information.
- A user may have different roles across different teams, subject to
  authorization rules.
Team Manager
- Create and edit teams.
- Manage roster and player details.
- Submit teams to eligible tournaments.
- View registration status and organizer decisions.
- Withdraw registration where rules permit.
- View team fixtures and statistics.
Organizer
- Create, edit, publish, suspend, and complete tournaments.
- Configure sport, format, dates, venue, eligibility, roster rules,
  and registration window.
- Review and approve/reject registrations.
- Manage participants, fixtures, schedules, and match results.
- Publish announcements.
- View tournament analytics.
- Correct results with an audit trail.
Platform Administrator
- Manage users and tournaments.
- Review reports and inappropriate content.
- Suspend/reactivate accounts where appropriate.
- View platform metrics and audit logs.
- Configure supported sports and platform settings.
Security rule: Role and ownership authorization must be enforced by
backend middleware/services, not merely by hiding frontend controls.
6. Core Functional Requirements
6.1 Authentication and Profiles
- Email/password registration and login.
- Secure password hashing.
- JWT-based authentication.
- Google OAuth may be added if configured; email/password remains
  available.
- Logout and session expiry handling.
- Profile editing and avatar upload.
- Optional password reset if an email provider is configured.
- Prevent users from changing their own roles through profile
  endpoints.
6.2 Team Management
- Team name, logo, sport, description, location, manager, and roster.
- Roster membership and player roles/positions.
- Validate team size against sport and tournament requirements.
- Invitation/approval workflow for team membership.
- Prevent duplicate or invalid registrations.
- Scope manager permissions to teams they manage.
6.3 Tournament Creation and Lifecycle
Tournament data includes: - Name, slug, description, banner/logo, sport,
event type, and organizer. - Format and sport-specific match
configuration. - Registration opening/closing dates and tournament
start/end dates. - Venue or online event details, location, and
timezone. - Entry capacity, roster constraints, and eligibility rules. -
Tie-break settings where supported. - Public/private visibility.

Lifecycle statuses: - Draft - Published / Registration Open -
Registration Closed - Upcoming - Ongoing - Completed - Cancelled -
Suspended

Validate status transitions. Completed tournaments must not accept new
registrations.
6.4 Registration
- Support team or individual/pair registration according to event
  type.
- Registration statuses: Pending, Approved, Rejected, Withdrawn,
  Waitlisted.
- Organizer review workflow.
- Enforce capacity and registration deadlines.
- Prevent duplicate registration.
- Provide clear reasons when registration is unavailable or rejected.
6.5 Fixtures and Scheduling
- Generate fixtures for supported formats.
- Allow organizers to adjust fixtures manually.
- Store round/group, match number, participants, venue, start time,
  and status.
- Detect scheduling conflicts where practical.
- Record rescheduling reason.
- Do not silently invalidate completed matches or bracket progression
  after edits.
- Fixture generation should be deterministic for identical
  inputs/configuration where practical.
6.6 Match Management and Scoring
Common match data: - Tournament, round/group, participants, scheduled
time, and venue. - Status: Scheduled, Live, Paused, Completed,
Postponed, Cancelled, Abandoned. - Validated sport-specific score
payload. - Winner or draw/no-result outcome. - Result
submission/confirmation metadata. - Audit history for score/result
changes.

Rules: - Validate scores against the selected sport. - Only authorized
organizers/scorekeepers may update scores. - Protect completed results
from casual edits. - Corrections require permission and audit records. -
Never calculate a winner from incomplete or invalid scores.
6.7 Standings and Statistics
- Calculate standings from confirmed results.
- Use sport-specific points and tie-breakers.
- Recalculate affected standings after authorized result corrections.
- Display played, won, lost, drawn/tied where applicable, points, and
  supported sport-specific metrics.
- Do not fabricate unavailable player statistics.
6.8 Public Tournament Pages
Each published public tournament page includes: - Overview, sport,
format, organizer, venue/online details. - Registration status and
rules. - Participants/teams. - Fixtures, results, standings or
brackets. - Announcements and schedule. - Shareable URL.

Private tournaments require appropriate access.
6.9 Search and Discovery
- Search by tournament name.
- Filter by sport, status, date, and location where available.
- Sort by upcoming or recently updated.
- Do not claim popularity sorting unless a real metric exists.
- Paginate results and provide loading, empty, and error states.
6.10 Notifications and Announcements
In-app notifications for: - Registration submitted/approved/rejected. -
Team invitations. - Fixture created or changed. - Match rescheduled. -
Result published. - Tournament announcements.

Email delivery is optional and must not be claimed unless a provider is
configured.
6.11 Real-Time Updates
Use Socket.IO for live score and match-status updates and relevant
notifications.
- Authenticate socket connections.
- Authorize access to tournament/match rooms.
- Persist authoritative data in MongoDB; sockets are delivery only.
- Refetch current state after reconnect.
- Provide refresh/polling fallback if sockets are unavailable.
6.12 Administration and Moderation
- Admin dashboard with platform metrics and recent activity.
- User suspension/reactivation.
- Tournament moderation.
- Report review.
- Audit logs for sensitive actions.
- Confirmation for destructive operations.
7. Main Application Pages
Public
- Landing page
- Tournament discovery
- Tournament details
- Public team profile
- Public player profile (privacy-aware)
- Login and registration
Authenticated User
- User dashboard
- Profile/settings
- My teams
- Team details and roster
- My registrations
- Notifications
Organizer
- Organizer dashboard
- Tournament creation/edit wizard
- Tournament management
- Registration review
- Team/participant management
- Fixture and schedule manager
- Match centre and score entry
- Standings/statistics
- Announcements
Admin
- Admin dashboard
- User management
- Tournament moderation
- Reports
- Audit logs
- Platform settings
8. UX and Design Requirements
- Professional, modern sports-tech visual identity.
- Responsive desktop, tablet, and mobile layouts.
- Clear information hierarchy for data-heavy tables and match views.
- Sport icons, team logos, and tournament banners create visual
  identity.
- Centralized design tokens for color, spacing, typography, radius,
  shadows, and states.
- Reusable components and consistent page layouts.
- Accessible labels, keyboard navigation, focus states, and sufficient
  contrast.
- Loading skeletons, empty states, validation messages, success
  feedback, and error states.
- Avoid excessive animation and clutter.
- Development demo data must be clearly seeded and must not be
  mistaken for live real-world data.
9. Technology and Architecture
Frontend
- React.js with Vite.
- Tailwind CSS.
- React Router.
- Reusable component system and layouts.
- Centralized API client and error handling.
- Authentication context/state and role-aware route guards.
- Form validation.
- Add Socket.IO client during integration.
Backend
- Node.js and Express.js.
- REST API under /api/v1.
- MongoDB with Mongoose.
- JWT authentication and role/ownership authorization.
- Centralized validation and error handling.
- Socket.IO server.
- Structured logging and audit records.
- Secrets stored only in backend environment variables.
Database
Suggested core models: - User - PlayerProfile - Team - TeamMembership -
Tournament - TournamentRegistration - Group - Match / Fixture -
MatchResult or validated sport-specific score payload - Standing -
Announcement - Notification - Report - AuditLog

Use references for major entities, indexes for frequent queries, and
bounded document structures. Do not store unbounded tournament histories
in a single document.
File Storage
- Cloudinary for avatars, team logos, and tournament banners.
- Validate file type and size.
- Keep Cloudinary credentials on the backend.
- Store asset identifiers and secure URLs in MongoDB.
- Do not publicly expose private documents.
10. API Design
All endpoints use /api/v1.

Suggested route groups: - /auth - /users - /teams -
/tournaments - /registrations - /matches - /standings -
/announcements - /notifications - /admin

Use appropriate HTTP methods/status codes, validate bodies/params/query
strings, return consistent response shapes, and document required
roles/ownership. Keep scoring and standings logic in tested domain
services rather than route handlers.
11. Security, Privacy, and Reliability
- Hash passwords with bcrypt or Argon2; never store plaintext
  passwords.
- Never commit secrets or expose backend secrets to frontend.
- Validate and sanitize inputs.
- Use Helmet, appropriate CORS, and rate limits for
  authentication/sensitive endpoints.
- Enforce authorization server-side for every protected operation.
- Prevent mass assignment through explicit writable fields.
- Validate upload MIME/type and size.
- Do not log passwords, tokens, or sensitive personal data.
- Separate public profile fields from private account data.
- Audit score corrections, tournament lifecycle changes, moderation,
  and role changes.
- Paginate large lists and index common query fields.
- Avoid N+1 query patterns.
- Use transactions when multi-document consistency requires them and
  the MongoDB deployment supports transactions.
- Handle duplicate requests safely where practical.
- Provide a health-check endpoint.
- Ensure the app remains usable if Socket.IO is unavailable.
12. Testing Requirements
Frontend
- Reusable component tests.
- Form validation tests.
- Route and role-guard tests.
- Responsive layout checks.
- Browser tests for critical journeys.
Backend
- Unit tests for scoring and standings calculations.
- Authentication and authorization API tests.
- Tournament lifecycle tests.
- Registration capacity and duplicate-registration tests.
- Fixture generation tests.
- Result and bracket progression tests.
- Upload validation tests.
- Socket authorization/event tests.
Critical Acceptance Scenarios
1. A user can register and sign in.
2. An organizer can create a draft tournament for each supported sport.
3. Valid tournaments can be published.
4. A team manager can register a team while registration is open.
5. An organizer can approve or reject a registration.
6. Fixtures can be generated for supported formats.
7. Authorized users can enter valid sport-specific scores.
8. Unauthorized users cannot modify fixtures or results.
9. Confirmed results update standings and bracket progression
   correctly.
10. Spectators can view public tournaments without signing in.
11. Authorized viewers receive live updates and reconnecting clients
    recover current data.
12. Sensitive admin actions and result corrections are auditable.
13. MVP Priorities
Must Have
- Authentication and role-based access.
- Seven sports, including individual Chess.
- User and team management.
- Tournament creation and lifecycle.
- Registration and approval.
- Knockout and round-robin formats; group stage where supported.
- Fixture scheduling.
- Sport-aware score/result entry.
- Standings and brackets.
- Public tournament pages.
- Responsive dashboards.
- Basic admin moderation.
- Validation, error handling, and tests.
Should Have
- Socket.IO live score delivery.
- In-app notifications.
- Cloudinary uploads.
- Announcements.
- Player statistics.
- Audit log interface.
Later / Optional
- Email notifications.
- Optional entry-fee payments.
- Advanced cricket ball-by-ball scoring.
- External esports game integrations.
- CSV exports and advanced analytics.
- Multi-language support.
14. Ten-Phase Implementation Roadmap
The project must use exactly ten whole-numbered phases. Do not create
decimal phases such as 1.1 or 2.1.
Phase 1 --- Frontend Foundation
- Inspect the repository and existing files before changing anything.
- Establish React + Vite + Tailwind.
- Define design tokens and application shell.
- Implement route structure, shared layouts, navigation, and
  foundational reusable components (buttons, inputs, cards, modals,
  tables, badges, loaders, feedback).
- Add responsive behavior and accessibility foundations.
- Configure environment-based API base URL and centralized API client
  placeholder.
- Add linting, tests, and build scripts.
- Use mock data only to validate frontend foundations.
- No backend, database, or real authentication.
- Run lint, tests, and production build; review desktop/tablet/mobile.
- Stop and report for explicit approval.
Phase 2 --- Authentication and User Profiles UI
- Login, registration, and forgot-password screens.
- Profile and settings UI.
- Role-aware navigation and dashboard shells.
- No real backend authentication.
- Stop for approval.
Phase 3 --- Discovery and Main Dashboard UI
- Landing page and tournament discovery.
- Sport/status/date/location filters and search.
- User dashboard and tournament overview cards.
- Public tournament detail UI.
- Stop for approval.
Phase 4 --- Team and Tournament Management UI
- Team creation and roster management.
- Tournament creation wizard.
- Sport-specific configuration forms.
- Registration review and participant management screens.
- Stop for approval.
Phase 5 --- Fixtures, Match Centre, Standings and Admin UI
- Fixture calendar and bracket views.
- Sport-specific score-entry interfaces.
- Standings and statistics.
- Notifications and announcements UI.
- Admin dashboard and moderation screens.
- Complete frontend-only flows with controlled mock data.
- Stop for approval.
Phase 6 --- Backend Foundation and Authentication
- Express server and MongoDB connection.
- Health endpoint.
- Security middleware and error handling.
- User model, registration, login, JWT, and role authorization.
- Tests and API documentation.
- Do not integrate frontend yet.
- Stop for approval.
Phase 7 --- Teams, Tournaments and Registrations APIs
- Team and membership models/APIs.
- Tournament model and lifecycle.
- Sport configuration validation.
- Registration and approval workflows.
- Cloudinary upload integration.
- Tests.
- Stop for approval.
Phase 8 --- Fixtures, Scoring, Standings and Real-Time APIs
- Fixture generation services.
- Sport-specific score validation and result services.
- Bracket progression.
- Standings calculations.
- Socket.IO authentication, rooms, and events.
- Notifications and announcements APIs.
- Tests for sport rules and calculations.
- Stop for approval.
Phase 9 --- Admin, Moderation and Hardening
- Admin APIs and moderation.
- Audit logs.
- Reports and platform analytics.
- Security review, rate limiting, input validation, and performance
  improvements.
- Backend tests and API documentation.
- Stop for approval.
Phase 10 --- Integration, Testing and Deployment
- Connect frontend to real APIs.
- Replace mock data in implemented flows.
- Integrate authentication, uploads, and Socket.IO.
- End-to-end testing and responsive review.
- Accessibility and security review.
- Production configuration and deployment documentation.
- Final acceptance checklist and handover.
15. Codex Working Rules
1. Treat this PRD as the product source of truth.
2. Before each phase, inspect the repository, package files, existing
   code, and documentation.
3. Do not overwrite or delete existing work without understanding its
   purpose.
4. Work only within the currently approved phase.
5. Never start the next phase automatically.
6. At phase completion, run relevant lint, tests, and build checks.
7. Report files created/changed, commands run, results, known issues,
   and remaining work.
8. Stop and wait for explicit user approval before proceeding.
9. Use exactly the ten whole-numbered phases defined here; no decimal
   sub-phases.
10. Do not introduce unrequested technologies or paid services.
11. Keep secrets out of source code and frontend environment variables.
12. Use modular, maintainable code and avoid unnecessary abstractions.
13. Never fabricate test results or claim unverified functionality.
14. Update documentation when approved implementation decisions change.
15. If a requirement is ambiguous or conflicts with this PRD, explain
    the issue and ask before making a consequential assumption.
16. Phase 1 Definition of Done
Phase 1 is complete only when: - React + Vite application runs
locally. - Tailwind CSS is configured and verified. - Main application
shell and responsive navigation work. - Route placeholders exist for
planned product areas. - Foundational reusable components are
implemented. - Design tokens and typography are centralized. - API base
URL is environment-configurable. - No backend, database, or real
authentication has been introduced. - Lint passes. - Relevant frontend
tests pass. - Production build passes. - Desktop, tablet, and mobile
layouts have been reviewed. - A Phase 1 completion report is provided. -
Codex stops for explicit approval.
17. Decisions Deferred Until Later
These decisions do not block Phase 1: - Final logo and visual brand
palette. - Whether Google OAuth is included in the first authentication
release. - Email provider selection. - Exact roster limits and detailed
competition rules for every sport. - Final sport-specific tie-break
rules. - Whether entry fees/payment processing are added later. -
Production hosting provider and domain. - Whether organizers can appoint
independent scorekeepers/referees.

Any scope change must be documented and approved before implementation.
End of PRD
