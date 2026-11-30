# Super100 Security Implementation Plan

Date: 2026-11-30  
Scope: repository-only audit of `/home/kapil/Desktop/kapil/Super100`.  
Mode: **AUDIT ONLY** — no application code, production configuration, database, or credentials were changed. No secret values are printed in this document; only environment-variable names are referenced.

This plan re-verifies the original high-severity findings (H1–H6) against the current source and adds findings discovered while inspecting authentication/JWT, registration, video access, course/quiz authorization, payments, Redis, rate limiting, proxy/CORS/headers, Docker, git history, and tests/CI.

## 0. Verified repository state

### Backend structure

The backend is a TypeScript CommonJS Express app:

- Entry: `backend/server.ts` → `node build/server.js` (`backend/package.json:6,13`).
- App wiring: `backend/app.ts`.
- Routers mounted under `/api/v1` at `backend/app.ts:84-105`.
- Controllers: `backend/controllers/*.ts`.
- Services: `backend/services/*.ts`.
- Models: `backend/models/*.ts`.
- Utilities: `backend/utils/*.ts`.
- Middleware: `backend/middleware/*.ts`.
- Tests: `backend/tests/*.test.ts`, `backend/jest.config.js`.
- Docker: `backend/Dockerfile`, `backend/.dockerignore`, root `docker-compose.yml`.

### Runtime facts present in the repository

- Express `^4.18.2`, `jsonwebtoken ^9.0.1`, `mongoose ^7.4.1`, `ioredis ^5.3.2`, `socket.io ^4.7.2` (`backend/package.json:20-39`).
- `express-rate-limit ^6.10.0` with installed/locked `6.11.2`; no Redis store configured in `backend/utils/rateLimit.ts:82-105`.
- `app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS ?? 1))` (`backend/app.ts:4`).
- Node cluster forks one worker per CPU core (`backend/server.ts:21-41`); the primary also runs scheduled jobs with its own DB connection (`backend/server.ts:22-26`).
- Production start uses compiled output (`backend/package.json:13`), so all fixes require rebuild/redeploy.
- `docker-compose.yml:7-12` injects `./backend/.env` via `env_file` and forces `NODE_ENV=production`.
- No Nginx/Cloudflare/PM2 configuration exists in this repository. Production edge behavior cannot be assumed; it must be checked on the host.
- Working tree at audit time: pre-existing `M super100/app.json` and untracked `reports/` (audit report copies). No application code was modified.

## 1. Confirmed original findings H1–H6

### H1 — Logout trusts unverified JWT payload and accepts GET

**Severity:** Medium (session revocation/forced logout; not authentication bypass)

**Affected files and endpoints**

- `GET /api/v1/logout` — `backend/routes/user.route.ts:42`.
- `optionalAuth` — `backend/middleware/auth.ts:110-146`.
- `readSessionFromRequest()` — `backend/controllers/user.controller.ts:357-381`.
- `logoutUser()` — `backend/controllers/user.controller.ts:383-425`.
- Cookie options — `backend/utils/jwt.ts:28-42`.
- Session deletion — `backend/utils/session.ts:111-128`.

**Current behavior**

- The route is a state-changing `GET` protected only by `optionalAuth`.
- `optionalAuth` verifies the access token when present, but deliberately continues anonymously on any error (`backend/middleware/auth.ts:141-144`).
- `logoutUser()` then falls back to `jwt.decode(token)` (`backend/controllers/user.controller.ts:373`), which does **not** verify the signature, and uses the decoded `id`/`sessionId` to delete the Redis session and user cache (`backend/controllers/user.controller.ts:395-408`).
- A caller who knows/guesses a `userId`/`sessionId` pair, or can trigger a victim's cookie-bearing GET request, can revoke that session. The response is always success (`backend/controllers/user.controller.ts:410-413,419-422`).
- Cookies are `httpOnly`, `secure` in production, and `sameSite: "none"` in production (`backend/utils/jwt.ts:31-33,39-41`), so cross-site cookie-bearing requests are possible unless another CSRF defense exists at the edge.

**Recommended solution**

1. Change logout to `POST` (or `DELETE`) and remove `GET` support after clients migrate.
2. Identify the session only from a **verified** access token or **verified** refresh token. If the access token is expired, call the same refresh-token verification path used by `updateAccessToken()` (`backend/controllers/user.controller.ts:428-448`) rather than `jwt.decode`.
3. Do not let `optionalAuth` be the only gate for a write operation. Require either `isAutheticated` or a dedicated `verifySessionToken` middleware.
4. Add CSRF protection for cookie-authenticated mutations: CSRF token/double-submit cookie, strict `Origin`/`Sec-Fetch-Site` checks, and `SameSite=Lax` where cross-subdomain is not required.
5. Clear cookies with the same `path`/`sameSite`/`secure` attributes used when setting them.

**Dependencies or migrations required**

- Mobile/web clients must switch logout call from GET to POST/DELETE.
- No database migration required; Redis session schema unchanged.

**Tests required**

- Forged/unsigned token containing arbitrary `id`/`sessionId` cannot delete a session.
- Expired but valid access token still logs out via verified refresh token.
- Anonymous logout clears cookies but deletes no server-side session.
- GET logout returns 404/405 after migration.
- Cross-site POST logout without CSRF token is rejected.

**Production deployment risks**

- Clients still calling `GET /logout` will break if the route is removed before release coordination; keep a temporary deprecated handler that performs no state change.
- `SameSite` change can affect `lms.*` ↔ `apilms.*` cross-subdomain login; verify domain/HTTPS design first.

### H2 — VdoCipher OTP/resolve endpoints allow unauthenticated paid-video access

**Severity:** Critical

**Affected files and endpoints**

- `POST /api/v1/getVdoCipherOTP` — `backend/routes/course.route.ts:99`; handler `generateVideoUrl()` — `backend/controllers/course.controller.ts:1196-1218`.
- `POST /api/v1/resolve-video-url` — `backend/routes/course.route.ts:104`; handler `resolveDirectVideo()` — `backend/controllers/course.controller.ts:1226-1349`.
- Access helpers exist but are not used here — `backend/services/course.service.ts:20-31,157-173`.
- VdoCipher secret usage — `backend/controllers/course.controller.ts:1207,1250,1277`.

**Current behavior**

- `getVdoCipherOTP` has no auth middleware at all and accepts any `videoId`, then returns VdoCipher OTP/playback info (`backend/controllers/course.controller.ts:1199-1213`).
- `resolve-video-url` uses `optionalAuth`, but `resolveDirectVideo()` never reads `req.user`/`req.sessionId`; it obtains OTP + playback info and returns direct MP4/HLS/DASH URLs to anyone who sends a valid `videoId` (`backend/controllers/course.controller.ts:1229-1233,1241-1282,1327-1333`).
- The route comment claims preview-only intent (`backend/routes/course.route.ts:101-104`), but no allowlist or entitlement check exists.
- A user can request a paid video ID and receive playable media without purchase/enrollment.

**Recommended solution**

1. Require `isAutheticated` for both endpoints. Keep a **free preview** path only via an explicit per-video allowlist stored server-side.
2. Map `videoId` to a course/subject curriculum item before calling VdoCipher. Reject IDs not present in any course.
3. Call `getCourseAccess(req.user, course)` (`backend/services/course.service.ts:157-173`) and require `access.full` or `access.subjects.includes(item.subject)`.
4. Apply a per-user strict limiter and short TTL; log denied attempts with `userId`, `videoId`, and reason (no secret values).
5. Prefer returning short-lived OTP/playback info rather than raw direct stream URLs to native clients; if direct URLs are required, sign/proxy them with short expiry.

**Dependencies or migrations required**

- Need a reliable `videoId` → course/subject mapping. If legacy videos lack it, add a migration/backfill before enforcing.
- Free-preview allowlist must be defined (DB field or config keys).
- Mobile players must handle 401/403 and preview states.

**Tests required**

- Anonymous paid `videoId`: 401.
- Authenticated non-owner paid `videoId`: 403.
- Subject buyer: allowed only for owned subject.
- Free course and allowlisted preview: allowed.
- Unknown/tampered `videoId`: 404/400.
- Rate limit and denied-attempt logging.

**Production deployment risks**

- Existing mobile builds may call these endpoints without tokens; coordinate app release.
- A bad mapping/backfill can block legitimate students; stage with production-like data before rollout.

### H3 — Activation token contains plaintext password

**Severity:** Critical

**Affected files and endpoints**

- `POST /api/v1/registration` — `backend/routes/user.route.ts:28`; `registrationUser()` — `backend/controllers/user.controller.ts:61-141`.
- `POST /api/v1/activate-user` — `backend/routes/user.route.ts:30`; `activateUser()` — `backend/controllers/user.controller.ts:149-186`.
- `POST /api/v1/resend-activation-otp` — `backend/routes/user.route.ts:32`; `resendActivationOtp()` — `backend/controllers/user.controller.ts:189-220`.
- `PendingRegistrationUser.password` — `backend/utils/auth.helper.ts:7-13`.
- `createActivationToken()` — `backend/utils/auth.helper.ts:134-145`.
- Token echoed to client — `backend/controllers/user.controller.ts:127-133,209-215`.

**Current behavior**

- Registration builds `PendingRegistrationUser` with the user-supplied plaintext password (`backend/controllers/user.controller.ts:119-124`).
- `createActivationToken()` signs `{ user, activationCode }`, where `user` includes that plaintext password (`backend/utils/auth.helper.ts:138-142`).
- The signed token is returned in the registration/resend response (`backend/controllers/user.controller.ts:132,214`) and must be sent back by the client.
- Anyone who obtains the token (logs, proxy caches, client storage, referral headers, leaked emails) can recover the plaintext password even though the JWT signature is valid. `activateUser()` creates the account directly from that payload (`backend/controllers/user.controller.ts:163-175`).

**Recommended solution**

1. Do not put credentials inside JWTs. Generate an opaque pending-registration ID; store pending user data server-side (Redis or DB) with a hashed password.
2. Activation token payload should be `{ pendingId, activationCodeHash }` with a short TTL (5 minutes).
3. Hash the 4-digit code with the pending salt before comparison; keep the existing OTP attempt/lock Redis keys.
4. After successful activation, delete pending data and OTP keys; rotate/consume the pending ID to prevent replay.
5. Remove `password` from `PendingRegistrationUser` and from all response bodies.

**Dependencies or migrations required**

- New Redis key namespace or `PendingRegistration` collection.
- Email template uses only the OTP code and name; no template change strictly required.
- Mobile/web registration flow must keep the opaque token instead of the old payload token.
- Existing in-flight activation tokens will become invalid; plan a short dual-read window or ask users to resend OTP.

**Tests required**

- Decoded activation token payload never contains `password`, `phone`, or other PII beyond the opaque ID/code hash.
- Activation succeeds with server-side pending record.
- Replay of consumed activation token fails.
- Tampered/expired token fails.
- Registration response does not contain plaintext password.

**Production deployment risks**

- In-flight registrations during deploy may fail; announce or support old token migration briefly.
- Redis/DB write failure must not fall back to embedding password in the token.

### H4 — Refresh-token rotation, replay detection, and TTL consistency are missing

**Severity:** High

**Affected files and endpoints**

- Token/cookie generation — `backend/utils/jwt.ts:14-42,44-67`.
- `GET /api/v1/refreshtoken` — `backend/routes/user.route.ts:40`; `refreshTokenUser()` — `backend/controllers/user.controller.ts:280-355`.
- `updateAccessToken()` — `backend/controllers/user.controller.ts:428-...`.
- Session store — `backend/utils/session.ts:18-22,59-84,96-117`.
- Socket token verification — `backend/socketServer.ts:60-79`.

**Current behavior**

- Default cookie expiry in `backend/utils/jwt.ts:15-21,29-38` is `ACCESS_TOKEN_EXPIRE=300` hours and `REFRESH_TOKEN_EXPIRE=1200` days if env values are absent (`.env.example:13-14` suggests `5`, i.e. 5 hours/5 days, but production values are not in the repo).
- `refreshTokenUser()` issues new access token with `expiresIn: "5m"` and refresh token with `expiresIn: "3d"` (`backend/controllers/user.controller.ts:323-337`), which does not match the cookie options from `jwt.ts`.
- Refresh verification checks signature, `id`, `sessionId`, and live session (`backend/controllers/user.controller.ts:296-319`), but there is no `jti`, token family, rotation, reuse detection, or replay blocklist.
- The session registry set `user:<id>:sessions` is created with `SADD` (`backend/utils/session.ts:83`) without an expiry; only individual session keys have `EX` (`backend/utils/session.ts:77-82,103-108`).
- Stolen refresh tokens can be replayed until the session is explicitly deleted or expires.

**Recommended solution**

1. Define one source of truth for TTLs (seconds) in env/config and use it for JWT `expiresIn`, cookie `maxAge`, and Redis `EX`.
2. Add `jti` and `family`/`sid` to refresh tokens. Store current refresh `jti` (hash) in the session record.
3. On refresh: verify signature, verify session, compare `jti`, rotate to a new `jti`, and revoke the old one atomically. If a used `jti` is presented again, revoke the whole family and force login.
4. Set an expiry on the sessions set equal to or greater than the maximum session TTL; prune stale members on write.
5. Clear cookies with the exact options used by `jwt.ts`; keep mobile Bearer flow compatible.
6. Apply strict rate limiting to `/refreshtoken` as well.

**Dependencies or migrations required**

- Redis session JSON schema change (`refreshJtiHash`, `familyId`, `rotatedAt`).
- Existing sessions lack `jti`; support a migration window where first refresh upgrades the record.
- Mobile clients must accept rotated refresh tokens from every refresh response.

**Tests required**

- Refresh rotates token and old token cannot be reused.
- Reuse of rotated token revokes family.
- Revoked session cannot refresh.
- Cookie TTL and JWT `exp` agree.
- Concurrent refresh requests do not both succeed with the same `jti`.

**Production deployment risks**

- Staggered backend workers during rollout can see mixed token formats; use a compatible dual-read window.
- Aggressive family revocation may log out legitimate users on flaky networks; log replay decisions and monitor.

### H5 — Course progress/Q&A IDORs, full-document responses, and public cache poisoning

**Severity:** Critical

**Affected files and endpoints**

- `GET /api/v1/get-course-progress/:id` — `backend/routes/course.route.ts:79`; handler `backend/controllers/course.controller.ts:730-754`.
- `PUT /api/v1/update-course-progress/:id` — `backend/routes/course.route.ts:80-84`; handler `backend/controllers/course.controller.ts:757-858`.
- `PUT /api/v1/add-question` — `backend/routes/course.route.ts:86`; handler `backend/controllers/course.controller.ts:867-912`.
- `PUT /api/v1/add-answer` — `backend/routes/course.route.ts:88`; handler `backend/controllers/course.controller.ts:922-1001`.
- `PUT /api/v1/add-review/:id` — `backend/routes/course.route.ts:90`; handler `backend/controllers/course.controller.ts:1010-...`.
- Correct authorization pattern exists in `getCourseByUser()` — `backend/controllers/course.controller.ts:481-540` and `backend/services/course.service.ts:157-173`.
- Public cache — `backend/controllers/course.controller.ts:373-395`.

**Current behavior**

- Progress endpoints only require `isAutheticated`; they do not call `getCourseAccess`/`canAccessCourse` before reading or writing progress for an arbitrary `courseId` (`backend/controllers/course.controller.ts:733-744,760-784`). Any logged-in user can create/read progress records for courses they do not own.
- `addQuestion()` and `addAnwser()` take `courseId`/`contentId` from the body and never verify access; both return the entire Mongoose course document including `courseData.videoUrl`, `questions`, and other paid fields (`backend/controllers/course.controller.ts:870-906,925-995`).
- `addReview()` checks `req.user.courses` using `course._id` while current enrollment entries store `{ courseId }` (`backend/controllers/course.controller.ts:1013-1026`; compare `backend/services/course.service.ts:16-23`); this is both an access-control and correctness defect.
- `getSingleCourse()` caches the full course document under the raw course ID (`backend/controllers/course.controller.ts:395`). On cache hit it deletes only `slides`/`notes` (`backend/controllers/course.controller.ts:377-386`), so a stale/edited cache entry can still expose `courseData.videoUrl`, `suggestion`, `questions`, or `links` to anonymous callers. Raw-ID keys also risk collisions with user cache keys (`backend/utils/jwt.ts:56`).

**Recommended solution**

1. Create a shared `requireCourseAccess` middleware that loads the course and calls `getCourseAccess(req.user, course)`; apply it to progress, Q&A, and review endpoints.
2. For subject buyers, validate that `lectureId`/`contentId` belongs to an unlocked subject, not just to the course.
3. Never return a raw Mongoose course document. Return explicit DTOs; strip `courseData.videoUrl`, `suggestion`, `questions`, `links`, `slides`, `notes` for public/partial responses.
4. Prefix Redis keys (`course:public:<id>`, `user:cache:<id>`, `quiz:...`) and add TTLs/invalidation on edit. Cache only sanitized public DTOs, never full documents.
5. Use `activeCourseEntry()`/`ownedCourseIds()` for review eligibility.

**Dependencies or migrations required**

- DTO/serializer layer (new helper) and cache-key migration; old raw-ID keys can be allowed to expire.
- Existing progress documents need no schema change, but access checks may reveal stale records.
- Mobile Q&A/review clients must handle 403 responses.

**Tests required**

- Non-owner cannot read/update progress for another course.
- Subject buyer cannot write progress or Q&A for locked subjects.
- Q&A responses contain no `videoUrl`/paid fields.
- Public course cache contains no paid fields after edit and before expiry.
- Review eligibility honors `{ courseId }` entries and expiry.

**Production deployment risks**

- Cache key migration can cause a temporary cache miss spike; acceptable if DB can handle it.
- Legitimate users with expired enrollment will correctly lose access; communicate policy.

### H6 — Khalti payment verification is not bound to pidx/order/plan or idempotent

**Severity:** High

**Affected files and endpoints**

- `POST /api/v1/create-order` — `backend/routes/order.route.ts:10`; `createOrder()` — `backend/controllers/order.controller.ts:33-189`.
- `POST /api/v1/payment/initiate-khalti` — `backend/routes/order.route.ts:19`; `initiateKhaltiPayment()` — `backend/controllers/order.controller.ts:202-273`.
- `POST /api/v1/subscription/initiate-khalti` — `backend/routes/subscription.route.ts:20-24`; `initiateSubscriptionPayment()` — `backend/controllers/subscription.controller.ts:162-230`.
- `POST /api/v1/create-subscription` — `backend/routes/subscription.route.ts:25`; `createSubscription()` — `backend/controllers/subscription.controller.ts:241-335`.
- Khalti lookup/initiate — `backend/services/payment.service.ts:11-22,37-67`.
- Order schema — `backend/models/order.Model.ts:11-25`.
- Manual QR payments — `backend/controllers/payment.controller.ts:161-...`, `backend/models/payment.model.ts:30-71`.

**Current behavior**

- Initiation creates `purchaseOrderId` as `<course|plan>-<user>-<Date.now()>` and sends `merchant_extra` with IDs (`backend/controllers/order.controller.ts:248-263`, `backend/controllers/subscription.controller.ts:204-220`).
- Verification (`createOrder`/`createSubscription`) looks up the payment only by client-supplied `pidx`, checks `status === "Completed"`, and checks the amount (`backend/controllers/order.controller.ts:102-113`, `backend/controllers/subscription.controller.ts:272-284`).
- It never verifies that the looked-up `pidx` corresponds to the submitted `courseId`/`subject`/`planId` or to the authenticated `userId`. `lookupKhaltiPayment()` simply returns `response.data` (`backend/services/payment.service.ts:12-22`).
- No persisted pending payment record or unique index on `pidx` exists for Khalti; the manual QR model has a unique `transactionCode` (`backend/models/payment.model.ts:46-51`) but Khalti flow does not use it.
- The same completed `pidx` can therefore be replayed for another same-priced course/plan or by another user. Concurrent requests can create multiple orders/subscriptions.
- `purchaseOrderId` uses `Date.now()` and is not stored server-side before verification, so it cannot be used as an idempotency key.

**Recommended solution**

1. Before initiation, persist a `PaymentIntent` with `intentId`, `userId`, `type`, `courseId`/`subject`/`planId`, `amount`, `currency`, `purchaseOrderId`, `status=pending`, and expiry. Use the `intentId` as Khalti `purchase_order_id`.
2. On verification, look up the intent by `purchaseOrderId`/intent ID, require it belongs to `req.user`, is pending/unexpired, and that the Khalti response `pidx`, amount, currency, and status match.
3. Store `pidx` with a **unique** index. Mark intents/orders atomically (`status=processing→completed`) using a transaction or compare-and-set; reward enrollment/subscription only once.
4. Reject repeated verification of the same `pidx` with 409/200 idempotent response instead of granting again.
5. Validate Khalti webhook/callback signatures if webhooks are enabled; do not trust return-query state.
6. Extend the existing manual QR idempotency pattern to all payment paths.

**Dependencies or migrations required**

- New `PaymentIntent` collection and unique indexes (`pidx`, `purchaseOrderId`).
- Existing orders/subscriptions lack binding fields; add a nullable `intentId`/`pidx` and backfill where possible.
- Client must pass the server-issued intent/order ID back during verification instead of only `pidx`.
- Khalti dashboard return/webhook URLs may need updating.

**Tests required**

- User A's completed `pidx` cannot activate a purchase for user B.
- Same `pidx` cannot unlock two courses/plans.
- Amount/currency/status mismatch rejected.
- Expired/pending intent rejected.
- Concurrent verification grants access once.
- Initiation stores the intent before calling Khalti.

**Production deployment risks**

- Real payments in flight during migration need a dual-read window or manual reconciliation.
- Unique-index creation on existing data requires duplicate detection first.
- Return URL changes must be validated in Khalti dashboard before release.

## 2. Additional confirmed findings

### A1 — Rate limiting is in-memory per worker and trusts a raw CF header

**Severity:** High

**Affected files/config**

- `backend/utils/rateLimit.ts:14-17,19-31,82-105`.
- `backend/app.ts:4,80-81`.
- `backend/server.ts:21-41` (one worker per CPU).
- `backend/.env.example:16-26`.
- `backend/package.json:29`; no Redis store package present.

**Current behavior**

- `express-rate-limit` uses its default `MemoryStore`; each cluster worker has an independent counter. Effective global limit is `max × worker count`.
- `clientIp()` uses the raw `cf-connecting-ip` header whenever `trust proxy` is a positive number (`backend/utils/rateLimit.ts:24-31`). If traffic does not always pass through Cloudflare, a client can spoof this header to rotate limiter keys.
- `RATE_LIMIT_GLOBAL_MAX=1000/15m` is high for a public API; strict limiter is IP + email/phone/token keyed.
- Repository contains no proxy config to confirm header overwrite behavior.

**Recommended solution**

- Add a shared store (`rate-limit-redis` or Upstash adapter) keyed by Redis so all workers share counters.
- Set `TRUST_PROXY_HOPS` to the real number of trusted hops; rely on Express `req.ip`/`X-Forwarded-For` with that configuration, or ensure the edge always overwrites `cf-connecting-ip`.
- Reject/ignore CF header when the request peer is not a trusted proxy.
- Add stricter per-route limits for video, refresh, OTP, payment, and upload endpoints.

**Dependencies/migrations**

- New dependency and `REDIS_URL`; no DB migration.

**Tests**

- Two workers share one counter.
- Spoofed `cf-connecting-ip` cannot bypass limit.
- `429` includes `Retry-After` and `RATE_LIMITED`.

**Production risks**

- Misconfigured proxy hops can rate-limit all users as one IP or allow bypass; validate at staging edge.

### A2 — Redis keys use raw IDs and some entries have no TTL

**Severity:** Medium

**Affected files/config**

- `backend/utils/jwt.ts:56` — `redis.set(user._id, ...)` with no TTL.
- `backend/controllers/course.controller.ts:395` — `redis.set(courseId, ...)` with 7-day TTL.
- `backend/controllers/user.controller.ts:170,343` — user cache writes; line 170 no TTL, line 343 7 days.
- `backend/utils/session.ts:13-16,77-84` — session keys prefixed, but sessions set has no TTL.
- `backend/utils/auth.helper.ts:45-46` and `backend/utils/passwordReset.ts:16-19` — OTP/reset keys are prefixed and TTL-managed.
- `backend/utils/quizCache.ts:25-39`, `backend/services/leaderboard.service.ts:39-52` — versioned caches with TTL.

**Current behavior**

- Raw user/course IDs as top-level Redis keys can collide with other cache namespaces and make scanning/invalidation unsafe.
- Some user caches are written without expiry, so role/purchase/email changes can stay stale until explicitly overwritten.

**Recommended solution**

- Adopt prefixes: `user:cache:<id>`, `course:public:<id>`, `payment:intent:<id>`.
- Add TTL to every cache write and invalidate on role/enrollment/password changes.
- Document key ownership in one module.

**Dependencies/migrations**

- Cache-key migration only; old keys expire or can be deleted with a scripted scan.

**Tests**

- Role change reflected immediately.
- All new keys have TTL.
- No cross-namespace key collision.

**Production risks**

- Temporary cache misses during key migration; monitor DB load.

### A3 — CORS/cookie/CSRF/security-header posture is incomplete

**Severity:** Medium

**Affected files/config**

- `backend/app.ts:36-63` — credentialed CORS with hardcoded origins plus `ORIGIN`.
- `backend/app.ts:130-136` — global error handler returns `err.message`.
- `backend/utils/jwt.ts:28-42`, `backend/utils/session.ts:36-41` — cookies `SameSite=None` in production.
- `backend/socketServer.ts:7-16,82-95` — separate socket CORS allowlist.
- `backend/package.json:20-39` — no `helmet`, no CSRF library.

**Current behavior**

- Credentialed CORS allows `https://super100.online`, `https://apilms.kapilrajkc.com.np`, `http://localhost:3000`, plus any comma-separated `ORIGIN` values. Hardcoded localhost in production is risky if env is misconfigured.
- Cookie-auth mutations rely on `SameSite=None` and no explicit CSRF token; GET logout and GET refresh worsen this.
- Two independent CORS allowlists (HTTP and socket) can drift.
- No security headers middleware; raw error messages can leak implementation detail.

**Recommended solution**

- Centralize allowed origins in env with explicit production/development profiles.
- Add CSRF defense for cookie-auth writes; convert all mutating GETs to POST/DELETE.
- Add `helmet` (CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, frame guards) with settings compatible with VdoCipher iframe and Next.js app.
- Sanitize 5xx messages; reserve detailed messages for logs.

**Dependencies/migrations**

- New `helmet`/CSRF dependency; front-end must send CSRF token/header.
- VdoCipher iframe CSP needs testing.

**Tests**

- Disallowed origin rejected with credentials.
- Cross-site mutation without CSRF token rejected.
- Security headers present.
- 5xx response has generic message.

**Production risks**

- Strict CSP can break the video iframe; roll out in report-only mode first.

### A4 — Docker build context can include backup env files; container hardening is minimal

**Severity:** High

**Affected files/config**

- `backend/Dockerfile:12` — `COPY . .`.
- `backend/.dockerignore:1-10` — ignores `.env` and `.env.example` but **not** `.env.backup` or `.env.before-zoom-update`.
- `backend/.env.backup`, `backend/.env.before-zoom-update` exist in the working tree (contents not read).
- `docker-compose.yml:3-14` — build context `./backend`, `env_file: ./backend/.env`, ports published, no resource limits/healthchecks/read-only root FS.
- `client/Dockerfile:13`, `client/.dockerignore:1-9` — similar `COPY . .` pattern, ignores `.env`/`.env.local` but not other `.env.*` variants.

**Current behavior**

- Backup env files are ignored by git but are **not** excluded from the Docker build context. If present at build time, they can be copied into the image layer even if not used at runtime.
- Containers run as default root user; no healthcheck, no CPU/memory limits, no seccomp/read-only notes in repository.
- Secrets are injected via `env_file`; no secret manager/rotation mechanism is defined in the repository.

**Recommended solution**

- Add `.env*` (except `.env.example`) to both `.dockerignore` files; use multi-stage builds that copy only required artifacts.
- Add non-root `USER node`, `HEALTHCHECK`, `stop_signal`, resource limits in compose, and `restart` policy already present.
- Use Docker secrets or external secret manager; rotate any credential that may have been baked into a pushed image.
- Scan built images for env-like strings (names only in reports, never values).

**Dependencies/migrations**

- Docker/compose changes and secret rotation coordination.

**Tests**

- Built image contains no `.env*` files beyond allowed examples.
- Container starts as non-root.
- Healthcheck reports healthy.
- Image scan finds no env backup filenames.

**Production risks**

- Rebuild/redeploy required; image rotation may briefly run old and new containers with different secrets.

### A5 — Git history needs secret scan; current tracked env files are only examples

**Severity:** High (operational if history contains secrets)

**Affected files/config**

- `git ls-files` currently tracks only `backend/.env.example`, `client/.env.example`, `super100/.env.example` among env files.
- Root `.gitignore:7-13` ignores `.env`/`.env.*` but re-includes `*.env.example`.
- History commit names observed: `2300e50 chore: add .gitignore, remove node_modules/build/.env from tracking, merge Mobile-App and super100 into monorepo`, plus older `a22d047`, `3a6e08d`, `e484924`.

**Current behavior**

- Working-tree `.env` files are ignored and not tracked now.
- A full content history scan was not run in this audit because it could print secret values. The removal commit indicates env files were tracked at some point, so exposure must be assessed with a secret scanner that reports locations only.

**Recommended solution**

- Run `gitleaks` or `trufflehog` over all branches/history with redacted output.
- Rotate any credential that was ever committed, even if later removed.
- Do not rewrite shared history without explicit team decision; rotation is the primary control.

**Dependencies/migrations**

- CI secret-scanning tool and credential rotation.

**Tests**

- CI secret scan passes.
- Known secret fingerprints no longer valid.

**Production risks**

- Rotation requires updating env/secrets on the production host and all mobile/web builds using public keys.

### A6 — Test coverage and CI gates are insufficient for these fixes

**Severity:** Medium

**Affected files/config**

- `backend/package.json:16` — `"test": "jest --runInBand"`.
- `backend/jest.config.js` — roots `backend/tests`.
- Existing tests: `env.ts`, `helpers.ts`, `migration.test.ts`, `quizSchedule.test.ts`, `quizUnits.test.ts`, `subjects.test.ts` plus `auth-regression.test.ts`, `payment-regression.test.ts`, `run-load-test.ts` and related load helpers exist in backend root (verify exact names when implementing).
- `.github/workflows/deploy.yml:12-43`, `.github/workflows/docker-publish.yml:11-40` — build/push only; no explicit test step.

**Current behavior**

- Unit coverage exists for scheduling/subjects/migrations, but there are no repository-level integration tests for H1–H6 flows (logout forgery, VdoCipher entitlement, activation payload, refresh replay, course IDOR, Khalti binding).
- CI can publish images without running `npm test`.

**Recommended solution**

- Add integration tests named after each finding (see test lists above) using `mongodb-memory-server`/`supertest` already in devDependencies (`backend/package.json:55-58`).
- Add a CI `test` job before build/push in both workflows.
- Add coverage thresholds for auth/payment modules.

**Dependencies/migrations**

- No runtime dependency; CI time increases.

**Tests**

- `npm test` passes locally and in CI.
- Build job depends on test job.

**Production risks**

- More CI time; flaky Redis/Mongo-memory tests must be fixed before gating deploy.

### A7 — Cluster + compiled build complicates rollout and limiter correctness

**Severity:** Medium

**Affected files/config**

- `backend/server.ts:21-41`.
- `backend/package.json:12-13`.
- `backend/Dockerfile:14,21`.

**Current behavior**

- `npm start` runs `build/server.js`; source edits alone have no production effect until `npm run build` and image redeploy.
- One worker per CPU amplifies A1 (per-worker in-memory limiter).
- Primary process runs cron jobs with its own DB connection; worker crashes are auto-restarted.

**Recommended solution**

- Make worker count configurable and bounded (for example `WEB_CONCURRENCY`).
- Use shared Redis limiter/session state (H4/A1).
- Deploy with rolling restart and verify compiled artifact contains the fix.

**Dependencies/migrations**

- Env var for worker count; no DB migration.

**Tests**

- `npm run build` then `npm start` smoke test.
- Worker count respected.
- Shared limiter works across workers.

**Production risks**

- Rolling deploy can mix old/new token formats; use compatibility windows for H3/H4/H6.

### A8 — Anonymous sockets can broadcast arbitrary notifications

**Severity:** Medium

**Affected files/endpoints**

- `backend/socketServer.ts:111-131` — `socket.on("notification", ...)`.
- `backend/socketServer.ts:28,113-125` — rooms and auth.

**Current behavior**

- Anonymous sockets are intentionally allowed, but they can emit `notification` with arbitrary payload and the server calls `emitToRooms([], "newNotification", data)` — a global broadcast.
- No validation, rate limit, or admin-room check exists on that event.

**Recommended solution**

- Require `socket.data.role === "admin"` for `notification` emits; otherwise disconnect/ignore.
- Validate payload schema and length; rate limit per socket.
- Prefer server-side notification creation through REST + Redis pub/sub rather than client-triggered global emits.

**Dependencies/migrations**

- Socket client changes only if it currently relies on anonymous emit.

**Tests**

- Anonymous emit ignored.
- Admin emit delivered.
- Malformed payload rejected.

**Production risks**

- Admin dashboard must send authenticated socket token.

### A9 — Remote media URL fetch is SSRF-capable

**Severity:** Medium

**Affected files/config**

- `backend/utils/media.ts:34-64` — `fetch(value)` for any `http(s)` URL.
- `backend/controllers/course.controller.ts:179-184,207-222` — admin slides/notes/thumbnail URLs flow into `uploadMedia()`.
- Admin-only route guards exist (`backend/routes/course.route.ts:36-56`), but SSRF risk remains from compromised admin input.

**Current behavior**

- Admin-supplied remote URLs are fetched server-side with no host/IP allowlist, redirect restriction, timeout, or size limit. Internal metadata endpoints could be reachable from the backend network.

**Recommended solution**

- Allow only public HTTPS hosts (or a configured media domain allowlist).
- Resolve DNS and block private/loopback/link-local ranges, including after redirects.
- Add timeout and max response size.
- Prefer client-side upload or signed fetch proxy.

**Dependencies/migrations**

- No DB migration; possibly a helper module.

**Tests**

- Private IP/localhost URL rejected.
- Redirect to private IP rejected.
- Oversized/slow response rejected.

**Production risks**

- Legitimate external media hosts must be allowlisted before enforcement.

### A10 — Very large body/upload limits create DoS surface

**Severity:** Medium

**Affected files/config**

- `backend/app.ts:66-69` — `express.json({ limit: "150mb" })` globally.
- `backend/routes/course.route.ts:28-34` — 2 GB single video upload to temp disk.
- `backend/server.ts:46-47` — `requestTimeout = 60 * 60 * 1000`.

**Current behavior**

- Every JSON request can carry up to 150 MB, not just course material endpoints.
- Video uploads can consume 2 GB of disk per request for up to one hour; no per-user quota or concurrent upload cap exists in the repository.

**Recommended solution**

- Apply large JSON limits per route only; default to ~1 MB globally.
- Move video upload to signed direct-to-object-storage flow or enforce per-user quotas, temp-file cleanup, and max concurrency.
- Add reverse-proxy body/timeouts at the edge.

**Dependencies/migrations**

- Route-level parser changes; mobile/web upload clients may need direct-upload support.

**Tests**

- Oversized JSON rejected with 413.
- Video over quota rejected and temp file removed.
- Concurrent upload cap enforced.

**Production risks**

- Large legacy course materials may exceed new limits; stage with representative payloads.

## 3. Prioritized security fix list

| Priority | Order | Fix | Why first |
|---|---:|---|---|
| P0 | 1 | H2 VdoCipher entitlement checks | Unauthenticated paid-content access; direct revenue loss |
| P0 | 2 | H3 Remove password from activation token | Plaintext credential exposure in signed token |
| P0 | 3 | H6 Khalti pidx binding + idempotency | Cross-user/cross-item unlock and replay |
| P0 | 4 | A4 Docker `.dockerignore` + secret rotation | Possible secret leakage in built image layers |
| P0 | 5 | A1 Shared Redis rate limiter + proxy IP trust | Current limiter is bypassable across workers/proxy header |
| P1 | 6 | H5 Course access gates + DTO/cache sanitization | IDOR and paid-field leakage |
| P1 | 7 | H4 Refresh rotation/replay/TTL unification | Stolen refresh token persistence |
| P1 | 8 | H1 Verified-session POST logout + CSRF | Forced logout/cross-site state change |
| P1 | 9 | A3 CORS/CSRF/helmet/error sanitization | Browser-side defense gaps |
| P1 | 10 | A5 Full git-history secret scan + rotation | Historical exposure assessment |
| P1 | 11 | A8 Socket admin-only notification emit | Anonymous global message injection |
| P2 | 12 | A2 Redis key prefixes/TTLs | Stale cache and collision risk |
| P2 | 13 | A7 Cluster/build rollout controls | Deployment correctness |
| P2 | 14 | A6 CI test gates | Prevents regressions of P0/P1 fixes |
| P2 | 15 | A9 SSRF guards for media fetch | Admin-input network pivot |
| P2 | 16 | A10 Body/upload limits | Availability hardening |

## 4. Cross-cutting implementation order

1. **Shared helpers first**
   - `requireCourseAccess` using `getCourseAccess`.
   - `verifySessionToken` usable by logout/refresh/socket.
   - Redis key module with prefixes + TTL constants.
   - Payment intent service with atomic state transitions.

2. **Then controllers**
   - Video handlers, registration/activation, logout/refresh, course progress/Q&A/review, order/subscription verification.

3. **Then infrastructure**
   - Rate-limit store, Docker ignores/hardening, CI test job, security headers, socket emit authorization.

4. **Then client coordination**
   - Logout method change, registration token format, payment verification payload, refreshed token storage, CSP/iframe validation.

## 5. Production deployment risks summary

- **Mixed versions during rolling deploy:** H3/H4/H6 change token/payment payload contracts; keep dual-read windows and monitor rejection rates.
- **Compiled build:** `npm start` uses `build/`; rebuild images before deploying.
- **Redis schema:** session records and cache keys change; use prefixes and expiry so old keys age out safely.
- **Unique indexes:** `pidx`/intent indexes require duplicate pre-check on existing data.
- **Proxy trust:** wrong `TRUST_PROXY_HOPS` can either bypass limits or block all users; validate at the real edge.
- **CSP/video:** strict CSP can break VdoCipher iframe; use report-only then enforce.
- **Secrets:** rotate credentials that may have been committed or included in backup env files in image layers; update production secret store before redeploy.
- **Testing:** CI test gate should be enabled after flaky tests are stabilized, otherwise deploys may be blocked unexpectedly.

## 6. Audit summary

- The repository already has meaningful controls: JWT signature verification in `isAutheticated`/`optionalAuth`, Redis-backed sessions, bcrypt password hashing, role/admin middleware, OTP throttles, and basic rate limiting.
- However, **five critical/high paths remain directly exploitable from the current code**: unauthenticated paid video access, plaintext password in activation JWT, unbounded Khalti `pidx` reuse, course progress/Q&A IDOR with full-document responses, and refresh-token replay/TTL inconsistency.
- Logout’s unverified `jwt.decode` fallback is a smaller but confirmed session-revocation flaw.
- Infrastructure gaps make some fixes incomplete: rate limits are per-worker in memory, CF IP header trust is unsafe without edge guarantees, Docker build context can include backup env files, and CI does not currently gate on tests.
- No production configuration or secrets were inspected or modified. Edge/proxy behavior, historical secret exposure, and real environment values must be verified on the host before finalizing deployment steps.
- **No code was changed; awaiting the next implementation instruction.**
