# Super100 Browser Idle Logout Root-Cause Report

Date: 2026-12-01

## 1. Confirmed root cause

There is no browser inactivity timeout, periodic auth logout, or
`visibilitychange`/focus logout handler in either frontend (`client/` or
`super100/`). The primary root cause was in the browser access-cookie renewal
path: its Max-Age matches the five-minute access-token lifetime, so after
expiry the browser stops sending `access_token`. `isAutheticated` previously
returned 401 immediately when that cookie was absent, even when the browser
still sent a valid `refresh_token`. The client then completed its initial
`/me` check without a user, and protected route guards sent the user home.

The earlier audit also found a separate, real concurrent refresh race. Its
same-device atomic rotation fix is present and remains necessary, but its test
used a manually supplied expired access cookie. That did not model the normal
browser request after cookie expiration and therefore missed the primary gap.
Requests carrying the same refresh cookie now use the same bounded,
same-device grace handling. Reuse outside the grace window or from another
device still revokes the affected session family.

## 2. Affected files and functions

- `backend/middleware/auth.ts` — `isAutheticated` calls
  `updateAccessToken` when the access cookie is absent but a refresh cookie is
  present, as well as when a supplied cookie JWT is expired. Redis failures
  return a service error rather than being treated as an expired login.
- `backend/controllers/user.controller.ts` — `rotateRefreshSession`,
  `updateAccessToken`, and `refreshTokenUser` verify/rotate refresh tokens,
  update cookies, and distinguish invalid/expired credentials from temporary
  service failures.
- `backend/utils/session.ts` — `rotateSessionRefreshToken` performs atomic
  Redis rotation and permits only matching same-device retries in the 10-second
  grace period. `resolveDeviceId` provides the device identifier cookie.
- `backend/utils/token.ts` — token lifetimes, JWT verification requirements,
  and deterministic rotated refresh-token IDs.
- `backend/utils/jwt.ts` — access/refresh cookie attributes and lifetimes;
  cookies are HttpOnly, use `Path=/`, and are Secure/SameSite=None in
  production. The refresh cookie lifetime follows the refresh-token TTL.
- `backend/middleware/csrf.ts` — CSRF validation remains enabled for unsafe
  cookie-authenticated requests. Requests carrying a valid Bearer access or
  refresh token are exempt, because a native client's cookie jar can contain
  stale web-auth cookies from an earlier login response. Without this exemption
  the first refresh after the five-minute access-token lifetime was rejected
  with `CSRF_ORIGIN_REQUIRED`, and the app cleared its stored session.
- `client/redux/features/api/apiSlice.ts` — browser RTK Query requests include
  cookies. Its refresh mutation is available but is not the automatic browser
  refresh mechanism; the backend middleware handles an expired access cookie
  on the protected request.
- `client/redux/features/auth/authSlice.ts` — `userLoggedIn` only replaces the
  stored access token when the response actually includes one, so `/me` cannot
  erase a valid token by omitting it.
- `client/redux/features/api/apiSlice.ts` — a failed `/me` check only marks
  the initial auth check finished; it does not dispatch logout.
- `backend/tests/securityFixes.test.ts` — refresh, replay, logout, and
  temporary-Redis regression coverage.

The separate `super100/` app is not the browser Next.js client. It has no idle
logout timer; its API wrapper deduplicates refresh requests and retains stored
tokens on network/service failures.

## 3. Changes implemented

- Updated `isAutheticated` to rotate a browser refresh cookie when the browser
  has naturally expired and omitted the access cookie. Bearer-token behavior
  is unchanged.
- Updated the `/me` integration tests to represent the actual browser request
  after ten minutes away: refresh and device cookies are present, while the
  expired access cookie is absent. The regression was first run before the
  middleware fix and failed with 401; it passes after the fix and verifies
  access and refresh cookie rotation.
- Updated the concurrent browser test to use the same refresh-cookie-only
  request shape, while retaining the same-device race and replay protections.
- Strengthened the temporary Redis failure test to use an expired browser
  access-cookie state (refresh cookie only). It verifies a `503` does not
  clear auth cookies and that a retry succeeds when Redis is available again.
- Exempted requests with a valid Bearer access/refresh token from the cookie
  CSRF check so native refreshes still work when an older app has stale auth
  cookies in its shared cookie jar; disallowed origins remain rejected first.
- The Expo app also sends `credentials: "omit"` so new logins do not populate
  that cookie jar. No token expiry or refresh-token reuse detection was
  weakened.

The request-level idle regression exercises the same protected request a
browser makes after returning to the site. It does not automate browser
navigation or visibility events; no browser E2E test runner is configured in
the frontend package.

## 4. Tests executed and results

- Pre-fix regression: the protected request with only a live refresh cookie
  failed with 401 as expected.
- `cd backend && npm test` — passed: 8 suites, 99 tests. This includes the
  ten-minute-away refresh-cookie-only request, native refresh with stale
  cookies, expired refresh-token rejection, simultaneous cookie-only requests,
  same-device refresh concurrency, replay detection, Redis outage/retry
  behavior, and explicit logout.
- `cd backend && npm run build` — passed.
- `cd client && npx tsc --noEmit` — passed.
- `cd client && npm run lint -- --file redux/features/api/apiSlice.ts --file redux/features/auth/authSlice.ts`
  — passed with no ESLint warnings or errors.
- `git diff --check` — passed.

Jest emitted the existing `ts-jest` `isolatedModules` deprecation warning; it
did not affect test results.

## 5. Remaining production verification

- Production deployment status cannot be established from this checkout.
  Verify that the deployed backend includes both the refresh-cookie-only
  middleware fix and same-device refresh fix.
- Through the approved secret manager, confirm consistent access/refresh
  secrets, issuer/audience, expiry settings, and CSRF secret across every
  production backend instance. Do not print secret values.
- After owner-approved deployment, test an existing account in two browser
  tabs: leave the site idle or switch to another website for longer than the
  access-token lifetime, then make protected requests in both tabs. Confirm
  both requests succeed and the session remains active.
- Verify that an expired refresh token requires sign-in, while a temporary
  Redis outage does not clear cookies or revoke a valid session.
- No production deployment, secret change, Redis clearing, or session
  invalidation was performed for this audit.
