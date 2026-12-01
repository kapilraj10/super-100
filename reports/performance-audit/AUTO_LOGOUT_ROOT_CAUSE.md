# Automatic Logout Root-Cause Investigation

Date: 2026-12-01

## Finding

**Confirmed root cause: concurrent refresh requests from one browser session
were treated as refresh-token theft.**

Access tokens default to a five-minute lifetime (`ACCESS_TOKEN_EXPIRE`, in
minutes). When an access token expires, protected cookie-authenticated requests
call the refresh path. If multiple requests or browser tabs send the same
refresh cookie at once:

1. The first request atomically rotates the stored refresh-token identifier.
2. The next request still carries the old, correctly signed token. The old
   implementation treated the now-mismatched identifier as reuse, revoked the
   Redis session family, and cleared both auth cookies.
3. This invalidated the replacement token from the first request and made the
   user appear logged out.

This behavior was directly confirmed before the fix: the existing concurrent
refresh test expected responses `200` and `401`, followed by a deleted session.
The short access-token lifetime increases how often this race can occur; it is
not itself a verification or expiration defect.

## Changes implemented

- `backend/utils/token.ts`: derives a deterministic next refresh-token `jti`
  using HMAC with `REFRESH_TOKEN`. Concurrent requests carrying the same
  verified refresh token therefore derive the same successor identifier.
- `backend/utils/session.ts`: the atomic Redis Lua rotation records only the
  previous/current `jti` hashes and Redis rotation time. It returns a
  `concurrent` result only when the exact previous token is retried within a
  10-second grace window from the same stored device ID. It does not store raw
  refresh tokens or raw `jti` values.
- `backend/controllers/user.controller.ts`: passes the presented token's
  hashed `jti` to the atomic operation. A same-device concurrent retry receives
  the same logical successor instead of revoking the family. Reuse outside the
  grace window, from a different device, or with a different token still
  revokes the affected family. Missing sessions return 401; Redis errors remain
  503 and do not clear a valid session.
- `backend/tests/helpers.ts` and `backend/tests/securityFixes.test.ts`: cover
  same-device refresh concurrency, the cookie-authenticated `/me` race, replay
  after the grace window, replay from a different device, expired JWTs, missing
  Redis sessions, temporary Redis failure, and logout behavior.
- `client/redux/features/auth/authSlice.ts`: `/me` returns a user but no
  `accessToken`. The auth reducer now preserves its current token when this
  optional field is absent rather than replacing it with `undefined`. Browser
  API requests continue to authenticate with cookies.

No secrets were changed, no existing sessions were invalidated, and no
production services or databases were accessed.

## Authentication/configuration audit

- Access and refresh JWTs use `HS256`, require expiration, and validate the
  configured issuer and audience (`JWT_ISSUER` / `JWT_AUDIENCE`, defaulting to
  `super100` / `super100-api`). Refresh tokens additionally require `jti` and
  token-family claims.
- `ACCESS_TOKEN_EXPIRE` is measured in minutes (default 5); refresh lifetime
  defaults to 5 days. Cookie lifetimes and Redis session TTLs use these same
  token TTL constants. No expiry values were changed.
- Production auth cookies are `Secure`, `HttpOnly`, `SameSite=None`, and
  `Path=/`. No `Domain` is set, so cookies remain host-only to the API host.
  The production device-ID cookie has the same security attributes and is
  needed to identify safe concurrent retries.
- The browser RTK Query base request uses `credentials: "include"`. Browser
  mutations obtain and send `X-CSRF-Token`; mobile requests use Bearer
  Authorization and send the device ID. CSRF validation remains enabled.
- Logout remains POST-only, verifies a signed access or refresh token against
  its owned Redis session, and clears cookies. The existing idempotency and
  forged-token protections remain intact.
- No PM2/ecosystem configuration exists in this repository. The checked-in
  Docker Compose setup starts `npm start`, which runs `build/server.js`; that
  server forks Node cluster workers. Workers inherit the same container
  environment and share Redis-backed sessions.
- The actual production host configuration is outside this checkout. The live
  values and consistency of `ACCESS_TOKEN`, `REFRESH_TOKEN`, `JWT_ISSUER`,
  `JWT_AUDIENCE`, `ACCESS_TOKEN_EXPIRE`, `REFRESH_TOKEN_EXPIRE`, and
  `CSRF_SECRET` across all production instances could not be verified. They
  must be consistent across instances; do not rotate secrets as a workaround.

## Tests and verification

- Baseline reproduction: targeted pre-fix concurrent-refresh test passed while
  asserting the faulty `200`/`401` result and session revocation.
- `cd backend && npm run build` — passed.
- `cd backend && npm test` — passed, 8 suites and 93 tests, including the
  different-device replay regression.
- Real Redis Lua integration on an isolated local Redis instance — passed:
  first rotation `ok`, same-device duplicate `concurrent`, expired replay
  `reuse`; the stored current `jti` hash matched.
- `cd client && npx tsc --noEmit` — passed.
- `cd client && npm run lint -- --file redux/features/auth/authSlice.ts
  --file redux/features/api/apiSlice.ts` — passed with no warnings or errors.
- The existing Jest configuration reports a `ts-jest` `isolatedModules`
  deprecation warning; the tests themselves pass.
- No live production browser test was run.

## Deployment and verification

1. Verify the same auth secrets, issuer/audience, expiry settings, and CSRF
   secret are configured for every production backend instance. Compare
   configuration through the approved secret manager without printing values.
2. Review and merge the change through the normal protected release process.
   The checked-in production workflow deploys only from `development` and
   requires explicit production confirmation. No deployment was performed.
3. There is no database migration. Do not clear Redis or revoke sessions.
4. After an approved deployment, check backend readiness and exercise an
   existing account in two browser tabs: let the configured access-token
   lifetime elapse, then load protected pages in both tabs at nearly the same
   time. Confirm both requests succeed and the account remains authenticated.
   Do not copy cookies or tokens into logs, terminals, screenshots, or tickets.
5. If rollback is needed, redeploy the previous approved backend image/code
   using the repository deployment guide. This change has no database
   migration; leave MongoDB and Redis data intact. Recheck `/health/ready` and
   normal login/refresh behavior after rollback.

## Remaining verification

- Confirm production environment consistency and actual container count on the
  deployment host; those are not visible from this repository.
- Complete the two-tab browser check after owner-approved deployment.
- The 10-second concurrent-retry allowance is intentionally narrow and bound
  to the session's device ID. Old-token reuse after that window or from another
  device continues to trigger family revocation.
