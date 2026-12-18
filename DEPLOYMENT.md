# TournaPro deployment preparation

TournaPro's production build and real backend have been verified locally. Public hosting has not been selected, purchased or deployed. This guide assumes one private Express process and a same-origin HTTPS frontend, so the browser can request /api/v1 and /socket.io through the same public host.

## Prerequisites

- Node.js 22+ and npm.
- Existing authorized Atlas cluster with transaction support and a database account scoped to the application database.
- Existing authorized Cloudinary Image and Video API credentials.
- An approved hosting arrangement and HTTPS domain or managed TLS certificate.

Use the existing Atlas and Cloudinary configurations. Provisioning another provider, public domain or hosting service requires the project owner's approval.

## Build and configure

From the repository root:

```powershell
npm ci
npm --prefix backend ci
npm run lint
npm test
npm --prefix backend test
npm --prefix backend run check
npm run build
```

Deploy the resulting dist/ directory as static assets and run the backend with its production environment supplied securely. The following values describe the intended configuration.

| Backend variable | Production value |
| --- | --- |
| NODE_ENV | production |
| HOST | 127.0.0.1 for a same-host reverse proxy |
| PORT | 4000 |
| CLIENT_URL | Exact approved HTTPS frontend origin |
| TRUST_PROXY_LOOPBACK | true only for the trusted loopback topology described below |
| MONGODB_URI | Approved Atlas connection string, supplied as a secret |
| JWT_SECRET | Unique strong random secret, supplied securely |
| JWT_EXPIRES_IN | 900 seconds |
| BCRYPT_ROUNDS | 12 |
| RESET_TOKEN_TTL_SECONDS | 900 |
| MEDIA_PROVIDER | cloudinary |
| CLOUDINARY_CLOUD_NAME | Approved cloud name |
| CLOUDINARY_API_KEY | Approved provider key, supplied securely |
| CLOUDINARY_API_SECRET | Approved provider secret, supplied securely |
| GOOGLE_CLIENT_ID | Google OAuth Web client ID |
| GOOGLE_CLIENT_SECRET | Google OAuth Web client secret, supplied securely |
| TOURNAMENT_CODE_SECRET | Optional independent stable secret of at least 32 bytes. Defaults to JWT_SECRET. Rotating it requires replacing codes. |

Generate new JWT secret material for production using Node's secure randomBytes function. Keep backend/.env and deployment secrets out of Git and frontend environment variables.

Frontend build variables are public. The recommended defaults are VITE_API_BASE_URL=/api/v1 and an empty VITE_SOCKET_URL, which resolves to the same origin. Development demo mode is ignored by production builds. Register the approved HTTPS frontend origin and exact /auth/google/callback redirect URI in the Google OAuth Web application configuration.

## HTTPS and reverse proxy

Configure the approved web server to serve dist/ at the frontend root, with SPA fallback to index.html for client-side paths. Preserve the URL path when forwarding /api/v1/ to http://127.0.0.1:4000. Forward /socket.io/ to the same Express listener with HTTP/1.1, WebSocket Upgrade support, polling support and suitable timeouts.

Terminate HTTPS at the reverse proxy. Set CLIENT_URL to the exact public HTTPS origin, with no path. The backend refuses unexpected browser origins.

For a reverse proxy on the same machine, keep Express bound to loopback, enable TRUST_PROXY_LOOPBACK=true and have the proxy overwrite X-Forwarded-For with the verified client address. Keep the backend port inaccessible to public traffic. For a different proxy topology, configure its exact trust boundary and client-address policy before deployment.

Start the backend from its own directory with npm start. The production application is intended to run behind the approved process supervisor and HTTPS proxy. Vite preview is for local review only.

## Health and operational verification

1. Confirm GET /api/v1/health returns 200 with database connected.
2. Confirm the HTTPS frontend, static assets and direct client-side routes load.
3. Check same-origin login and session restoration, then logout.
4. Check public discovery, a score display, role-protected routes and authorized WebSocket room subscription. Guest viewers refresh via REST.
5. Confirm authenticated PNG uploads through the backend and correct provider references. Use approved isolated test assets.
6. Confirm unauthorized protected access and unapproved browser origins are rejected.
7. Monitor sanitized application logs and provider usage. Preserve existing application records.

Use a single backend process for the initial deployment. Socket.IO rooms and request rate limits are process-local. Scaling to multiple instances requires an approved shared adapter, rate-limit store and appropriate infrastructure. No additional infrastructure has been configured.

## Administrative access

New accounts have the Player role. Register the intended administrator account and, as the trusted operator, run the existing bootstrap command from backend only if there is no active administrator.

```powershell
npm run admin:bootstrap -- registered-email@example.test --confirm-bootstrap
```

Use the actual registered account address. The bootstrap command refuses to create another first administrator. Subsequent role and account-status changes use the authorized admin workspace and are audited.

## Current limitations

- Password recovery forms use the actual API. Email delivery is unconfigured, so no reset message is sent. Google OAuth has been verified with a real local sign-in. A production domain will require its own authorized origin and callback configuration.
- Invitations and pair entries use a participant's shared account ID. Team invitation activity is available in My Teams. Tournament updates appear in the Notifications centre.
- Uploads are PNG only, at most 1 MiB and 2048 pixels per side. Local storage remains available for eligible isolated loopback development.
- Confirmed league and group standings use the supported sport-specific metrics. Team-level scorecards do not provide individual player performance, and cricket net run rate is unavailable. Completed score corrections, knockout cancellation requiring bracket resolution and waitlisting are outside the current backend contract.
- Account preferences persist. External delivery is unavailable without an approved provider. Session expiration requires another sign-in.
- The production build was tested against isolated Atlas and Cloudinary data. Public hosting, domain and live HTTPS configuration have yet to be approved and verified.
