# Super100 Production Deployment and Rollback Guide

## Readiness decision

**Do not deploy this worktree as-is.** Tests and builds pass, and the
configured Redis/MongoDB endpoints answered read-only pings, but production
readiness is not established:

- The current branch is `ui` and the worktree is dirty.
- Production deployment is now manual, requires explicit confirmation, is
  limited to the `development` ref, and targets the GitHub `production`
  environment. Required reviewers still need to be configured and verified in
  repository settings; a workflow environment without protection rules does
  not provide an approval gate.
- The manual image-publish workflow now refuses refs other than
  `development` and publishes unique per-run tags. Production deployment
  passes the pushed image digests to Compose.
- Checked-in Compose retains local build contexts but also accepts exact
  `BACKEND_IMAGE` and `CLIENT_IMAGE` references. The deployment workflow sets
  those to the image digests produced by that run and runs Compose with
  `--no-build`.
- The workflow's home-server path and actual deployed Compose file are outside
  this repository and were not inspected.
- Compose publishes backend port 5007 and frontend port 3000. No firewall,
  reverse-proxy, Cloudflare Tunnel, or origin restriction is defined here.
- Compose now has backend MongoDB/Redis readiness checks, a frontend HTTP
  health check, and waits for backend health before starting the client. The
  actual host Compose file must be verified to contain these changes.
- No production database backup/restore evidence or executed application
  rollback test is present.

No deployment was performed. Obtain explicit owner approval after the blockers
below are resolved.

## Current runtime/deployment observations

- **Branch/worktree:** `ui`; multiple security-hardening changes are
  uncommitted. Review and commit only the intended changes on a protected
  release branch after owner approval.
- **Docker:** Backend image uses Node 22 and runs the TypeScript build; the
  frontend image uses Node 24 and builds Next.js. The root Compose file sets
  backend `NODE_ENV=production`, loads local env files, and publishes ports
  `5007:5000` and `3000:3000`.
- **PM2:** No PM2/ecosystem configuration exists. Compose uses
  `restart: unless-stopped`.
- **CI/CD:** Both workflows publish unique per-run GHCR tags. Production
  deployment is manually dispatchable only from `development` after a
  confirmation input, and is attached to the `production` GitHub Environment.
  Configure required reviewers on that environment; repository files cannot
  prove the external protection is active. Runner access and host
  configuration are also external.
- **Health:** `/health/ready` returns success only when MongoDB is connected
  and Redis answers `PING`. Compose checks backend and frontend health and
  waits for backend health before starting the frontend.
- **Redis/MongoDB:** `REDIS_URL` is mandatory at Redis-client initialization;
  limiters fail closed on Redis errors. `DB_URL` is used by the MongoDB
  connector, which retries after connection errors. Read-only pings from this
  workspace succeeded, but the target environment was not identified.
- **Backup tooling:** `mongodump` is available on this workspace; no
  repository-managed production backup or restore job was found. No backup or
  restore was executed.

## Required environment variable names

Use the approved deployment secret manager. This list contains names only;
never copy production values into this guide, source control, terminal logs,
or chat.

### Core backend

- `NODE_ENV`, `PORT`
- `DB_URL`, `REDIS_URL`
- `ACCESS_TOKEN`, `REFRESH_TOKEN`, `ACTIVATION_SECRET`
- `JWT_ISSUER`, `JWT_AUDIENCE`
- `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`,
  `ZOOM_SDK_KEY`, `ZOOM_SDK_SECRET` (startup validation requires the Zoom
  credentials)

### Origins, proxy, and security controls

- `ORIGIN`, `CLIENT_URL`
- `TRUSTED_PROXY_CIDRS` (only explicit, verified proxy CIDRs; leave empty if
  none is directly in front of Node)
- `CSRF_SECRET` (recommended dedicated secret; current code falls back to
  `ACCESS_TOKEN`)
- `RATE_LIMIT_HASH_SECRET` (recommended dedicated secret; current code falls
  back to `ACCESS_TOKEN`)
- `ENABLE_HSTS` (leave unset/false until public HTTPS is verified)
- `ACCESS_TOKEN_EXPIRE`, `REFRESH_TOKEN_EXPIRE`
- `RATE_LIMIT_GLOBAL_MAX`, `RATE_LIMIT_GLOBAL_WINDOW_MS`,
  `RATE_LIMIT_LOGIN_MAX`, `RATE_LIMIT_LOGIN_WINDOW_MS`,
  `RATE_LIMIT_REGISTRATION_MAX`, `RATE_LIMIT_REGISTRATION_WINDOW_MS`,
  `RATE_LIMIT_OTP_MAX`, `RATE_LIMIT_OTP_WINDOW_MS`,
  `RATE_LIMIT_PASSWORD_RESET_MAX`, `RATE_LIMIT_PASSWORD_RESET_WINDOW_MS`,
  `RATE_LIMIT_REFRESH_MAX`, `RATE_LIMIT_REFRESH_WINDOW_MS`,
  `RATE_LIMIT_VIDEO_MAX`, `RATE_LIMIT_VIDEO_WINDOW_MS`,
  `RATE_LIMIT_PAYMENT_INIT_MAX`, `RATE_LIMIT_PAYMENT_VERIFY_MAX`,
  `RATE_LIMIT_PAYMENT_WINDOW_MS`, `RATE_LIMIT_UPLOAD_MAX`,
  `RATE_LIMIT_UPLOAD_WINDOW_MS`, `RATE_LIMIT_QUIZ_SUBMISSION_MAX`,
  `RATE_LIMIT_QUIZ_WINDOW_MS`, `RATE_LIMIT_CHAT_WRITE_MAX`,
  `RATE_LIMIT_CHAT_WINDOW_MS`, `RATE_LIMIT_ADMIN_MAX`,
  `RATE_LIMIT_ADMIN_WINDOW_MS`, `RATE_LIMIT_STRICT_MAX`,
  `RATE_LIMIT_STRICT_WINDOW_MS`

### Feature-dependent backend

- Khalti: `KHALTI_SECRET_KEY`, `KHALTI_BASE_URL`, `KHALTI_RETURN_URL`,
  `KHALTI_WEBSITE_URL`
- VdoCipher: `VDOCIPHER_API_SECRET`
- Media storage: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
  `R2_BUCKET_NAME`, `R2_REGION`, `R2_ENDPOINT`, `API_PUBLIC_URL`
- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SERVICE`, `SMTP_MAIL`,
  `SMTP_PASSWORD`
- Optional video subscription configuration:
  `SUBSCRIPTION_VIDEO_COURSE_IDS`

### Client build/runtime

- Next.js Docker build args: `NEXT_PUBLIC_SERVER_URI`,
  `NEXT_PUBLIC_SOCKET_SERVER_URI`
- Expo/mobile: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WEB_URL`,
  `EXPO_PUBLIC_ZOOM_MOBILE_MODE`
- Deployment Compose image references: `BACKEND_IMAGE`, `CLIENT_IMAGE`.
  The deployment workflow supplies digest-pinned values; local development
  uses the `super100-backend:local` and `super100-client:local` defaults.

Check `backend/.env.example` and the actual feature code before changing this
inventory. Never put actual secret values in either example or this file.

## Required owner/operator actions before deployment

1. **Approve the release path.** Confirm protected branch rules and required
   reviews/checks. Configure the GitHub `production` Environment with required
   reviewers and verify that an unapproved workflow cannot reach the
   self-hosted deployment job. Dispatch only from the approved `development`
   ref and require the confirmation input.
2. **Verify immutable artifact use.** Production workflow deploys by the
   exact image digests returned by GHCR and records them in the GitHub run
   summary. Verify the host Compose file contains the same digest-based image
   configuration. Retain the prior digests for rollback; do not rely on
   mutable tags.
3. **Verify the actual host.** Confirm the self-hosted runner path and
   deployed Compose configuration; do not assume they match the checked-in
   files.
4. **Restrict ingress.** Permit public traffic only through the verified
   Cloudflare/proxy path. Restrict direct access to ports 5007/3000 and
   configure `TRUSTED_PROXY_CIDRS` only for the actual direct proxy network.
   Verify Cloudflare's current ranges and ensure the edge overwrites/maintains
   forwarding headers safely.
5. **Verify readiness gates.** The checked-in app and Compose now include
   MongoDB/Redis readiness and service health checks. Confirm the deployed
   checkout has these changes, then execute smoke tests before declaring the
   rollout successful.
6. **Verify secrets and rotation.** Use
   [`SECRETS_ROTATION_CHECKLIST.md`](./SECRETS_ROTATION_CHECKLIST.md) to
   determine which historically committed credentials are active or reused.
   Rotate only with each credential owner's approval. Removing history does
   not replace rotation.
7. **Verify payment indexes.** The security implementation declares sparse
   unique indexes for Khalti payment intent identifiers, provider transaction
   IDs, and related order/subscription references. There is no separate
   migration command in this repository. Check for conflicting existing
   values and verify the production indexes before enabling payment traffic.
   Do not delete data to force index creation.
8. **Back up and restore-test MongoDB.** Use the approved backup service or
   MongoDB Database Tools. Store credentials in a protected config/secret
   file, not command-line text. Restrict backup files to owner-only access,
   encrypt them at rest, and test restore into a separate database before the
   release.
9. **Plan code and data rollback.** Retain the previous immutable image
   digests and a verified pre-deploy backup. No image-pruning step runs in the
   deployment workflow. The manual rollback command below must be tested in
   staging before release. Never restore over production without explicit
   owner approval.
10. **Run browser/provider smoke tests** listed below in staging, then again
    after the owner-approved production rollout. Enable HSTS only after
    confirming HTTPS at every public route that should be covered.

## Non-deploying preflight commands

These commands validate the checked-out tree; they do not deploy:

```sh
git status --short
git rev-parse --abbrev-ref HEAD
docker compose config --quiet

cd backend
npm test -- --runInBand
npm run build

cd ../client
npx tsc --noEmit
npm run lint
npm run build

cd ../super100
npx tsc --noEmit
npm run lint
```

The above checks were executed during this verification and passed. Existing
frontend lint/build warnings remain. The test suite does not contact real
payment/video/Zoom providers.

## Backup and rollback procedure

The repository does not prove that a production backup schedule exists. Have
the database owner confirm a current, restorable snapshot before deployment.
If using MongoDB Database Tools, an operator-managed config file should be
outside the repository and restricted (for example mode `600`); it must not
be printed or copied into logs.

Example operator workflow (paths and secret config must be provisioned by the
owner):

```sh
umask 077
backup_path="/secure/backups/super100-$(date -u +%Y%m%dT%H%M%SZ).archive.gz"
mongodump \
  --config /secure/secret-store/super100-mongodump.yml \
  --archive="$backup_path" \
  --gzip
sha256sum "$backup_path"
```

Restore-test into a new isolated database namespace first. Replace the
namespace placeholders with verified database names. Do not add `--drop` and
do not point this validation restore at production:

```sh
mongorestore \
  --config /secure/secret-store/super100-mongorestore.yml \
  --archive=/secure/backups/super100-<timestamp>.archive.gz \
  --gzip \
  --nsFrom='<source_db>.*' \
  --nsTo='<restore_validation_db>.*'
```

For application rollback, use the exact previous known-good digests recorded
in the successful GitHub deployment summary. Run on the deployment host from
the directory containing the verified Compose file:

```sh
export BACKEND_IMAGE='ghcr.io/kapilraj10/super100-backend@sha256:REPLACE_WITH_PREVIOUS_DIGEST'
export CLIENT_IMAGE='ghcr.io/kapilraj10/super100-client@sha256:REPLACE_WITH_PREVIOUS_DIGEST'
docker compose pull
docker compose up -d --no-build backend client
docker compose ps
```

Confirm both services become healthy before closing the rollback. Preserve
additive database indexes during code rollback. A database restore or
destructive schema change requires a separate maintenance plan and owner
approval.

## Owner-approved deployment sequence

Do **not** run this sequence outside the protected GitHub Environment workflow.
The deployment workflow sets the image digest variables; verify required
reviewers, actual host configuration, backup, branch protections, and
maintenance approval first:

```sh
docker compose config --quiet
docker compose pull
docker compose up -d --no-build backend client
docker compose ps
```

The current GitHub workflow no longer deploys automatically on a push. Do not
remove the required-environment protection or bypass the confirmation gate.
Do not prune old images before the rollback window ends.

## Post-deploy smoke checklist

- Health/readiness endpoints report the expected dependency state.
- Login, registration, activation, logout, refresh, and password reset work
  through the production browser and mobile app.
- Course entitlement, progress, Q&A, and quiz submission respect user
  ownership.
- VdoCipher OTP is returned only to an entitled user and video playback works.
- Khalti sandbox/approved production flow verifies the server-side order,
  amount, currency, replay, and idempotency behavior.
- Zoom live class grants camera/microphone permissions and establishes the
  meeting; Socket.IO/WebSocket connects through the verified proxy.
- Admin dashboard and uploads operate with CSRF headers and no CSP violations.
- Send direct-origin requests with spoofed forwarding headers and verify the
  network firewall blocks them or the application uses the socket peer.
- Verify Redis rate limits return 429/Retry-After and a Redis failure returns
  503 rather than disabling protection.
- Keep HSTS disabled until public HTTPS and all affected domains are
  confirmed.
