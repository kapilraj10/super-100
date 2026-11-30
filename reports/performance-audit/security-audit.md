# Security Audit — Super100

**Status:** Static source audit of the checked-out repository (`backend/`, `client/`, `super100/`, Compose/CI config). No external systems, production data, or real accounts were accessed. No application code was modified. No secrets/`.env` values are reproduced; only variable names are listed.

**Labels:** `[Confirmed]` = directly evidenced in source/config; `[Measured]` = observed at runtime on the isolated staging instance; `[Unknown]` = cannot be established from source alone.

---

## 1. Executive summary

The application has a reasonable baseline: JWT signature verification, server-side Redis sessions, bcrypt cost 10, role/permission middleware, and global + strict rate limiting. However, there are several high-severity issues that should be fixed before exposing this to untrusted traffic:

1. Unauthenticated session revocation via unsigned JWT decode (logout).
2. Unauthenticated paid-video OTP/resolve endpoints using the server's VdoCipher secret.
3. Plaintext password embedded in activation JWT returned to the client.
4. No refresh-token rotation and very long default session TTL.
5. Multiple IDOR/entitlement gaps on course progress and Q&A endpoints.
6. Khalti payment verification lacks pidx↔order↔user binding and replay/idempotency guarantees.
7. In-memory per-worker rate limits with `CF-Connecting-IP` trust — bypassable under common proxy setups.
8. No security headers, cookie-auth CSRF defense, or role allowlist.

---

## 2. Findings (severity ranked)

### HIGH

#### H1 — Unauthenticated forced logout / session revocation using unsigned JWT `[Confirmed]`
- `backend/routes/user.route.ts:42` — `userRouter.get("/logout", optionalAuth, logoutUser);`
- `backend/controllers/user.controller.ts:360-381` uses `jwt.decode(token)` (no signature verification) to extract `id` and `sessionId` from `Authorization`, `access_token` cookie, or `refresh_token` cookie.
- `backend/controllers/user.controller.ts:395-408` then calls `deleteUserSession(userId, sessionId)` and `redis.del(userId)`.
- **Impact:** Any unauthenticated caller can craft a JWT-shaped string with arbitrary `id`/`sessionId` claims and revoke another user's session, forcing logout / denial of service. `jwt.decode` explicitly does not verify signatures.
- **Fix:** Only revoke sessions from `req.user`/`req.sessionId` established by `jwt.verify` in auth middleware. Change logout to `POST` and add CSRF protection for cookie-auth.

#### H2 — Unauthenticated VdoCipher OTP / video resolution (paid media bypass) `[Confirmed]`
- `backend/routes/course.route.ts:99,104` — `/getVdoCipherOTP` has no auth; `/resolve-video-url` only has `optionalAuth`.
- `backend/controllers/course.controller.ts:1196-1218` calls `https://dev.vdocipher.com/api/videos/${videoId}/otp` with `Apisecret ${process.env.VDOCIPHER_API_SECRET}` using a raw client-supplied `videoId`.
- `backend/controllers/course.controller.ts:1226-1265` resolves playback URLs without checking purchase/enrollment/preview entitlement.
- **Impact:** Anyone can mint playback capability for arbitrary video IDs using the server secret; paid content controls are bypassed. Also an external-API cost/abuse vector.
- **Fix:** Require auth; resolve video ID from a DB-owned lesson record; verify entitlement (`getCourseAccess`/`canAccessCourse`) before issuing OTP; apply a dedicated strict limiter; audit usage.

#### H3 — Plaintext password inside activation JWT returned to client `[Confirmed]`
- `backend/utils/auth.helper.ts:7-13,134-145` — `PendingRegistrationUser` contains `password`; `jwt.sign({ user, activationCode }, ACTIVATION_SECRET, { expiresIn: "5m" })`.
- `backend/controllers/user.controller.ts:119-133,209-215` returns `activationToken` in JSON responses.
- **Impact:** JWT payload is base64url, not encrypted. Plaintext password can leak via client storage, browser tooling, logs, proxies, or token reuse.
- **Fix:** Store pending registration server-side keyed by an opaque random token; store only a hashed OTP; return only the opaque token.

#### H4 — Refresh tokens are not rotated; long-lived sessions `[Confirmed]`
- `backend/controllers/user.controller.ts:323-350,473-497` issues new access + refresh tokens with the same `sessionId` without invalidating the previous refresh token.
- `backend/utils/session.ts:18-22` — default `REFRESH_TOKEN_EXPIRE` is `1200` days.
- `backend/utils/jwt.ts:56` — `redis.set(user._id, ...)` has no TTL.
- **Impact:** A stolen refresh token can be replayed until session revocation/expiry; a very long replay window by default; stale cached user/role data.
- **Fix:** Implement per-token `jti` rotation with reuse detection, set realistic TTLs (e.g., 7–30 days), and set TTLs on all cache writes.

#### H5 — Course entitlement/IDOR gaps `[Confirmed]`
- `backend/controllers/course.controller.ts:730` (`getCourseProgress`) and `:757` (`updateCourseProgress`): no enrollment/access check for `courseId`.
- `backend/controllers/course.controller.ts:867-912` (`addQuestion`) and `:922-1001` (`addAnwser`): no entitlement check; both return the **full course document** (`:904-907`, `:993-996`) to the caller.
- **Impact:** Any authenticated user can read/modify progress or post Q&A on courses they have not purchased, and can receive paid course structure/metadata.
- **Fix:** Enforce the existing `getCourseAccess`/`canAccessCourse` helpers on every course-scoped read/write; return minimal DTOs, not full documents.

#### H6 — Khalti verification lacks binding, replay and idempotency `[Confirmed]`
- `backend/services/payment.service.ts:12-21` — lookup by `pidx` only.
- `backend/controllers/order.controller.ts:102-121` and `backend/controllers/subscription.controller.ts:...` verify `status === "Completed"` and amount, but do **not** bind the lookup result to the stored `purchase_order_id`/user/course/plan/`merchant_extra`.
- `backend/models/order.Model.ts:11-25` and `backend/models/subscription.model.ts:14-51` have no unique consumed-`pidx` constraint.
- **Impact:** Replayed or cross-context completed payment identifiers may grant unintended access; concurrent submissions can double-process.
- **Fix:** Store initiation records server-side; add unique index on provider+`pidx`; verify all binding fields on lookup; make grant+record atomic/idempotent.

---

### MEDIUM

#### M1 — SSRF via user-controlled media URLs `[Confirmed]`
- `backend/utils/media.ts:46-53` fetches arbitrary `http(s)` URLs with `fetch(value)`.
- `backend/controllers/user.controller.ts:747-776` passes `req.body.avatar` into `uploadMedia`.
- **Impact:** Authenticated SSRF from the app server, plus a potential exfiltration path (fetched content re-hosted as a media URL).
- **Fix:** Accept only uploads/data URLs, or enforce strict allowlists, block private/link-local/loopback IPs, disable redirect-following to disallowed targets, and cap size/time.

#### M2 — Rate-limit identity trusts `CF-Connecting-IP` `[Confirmed]`
- `backend/app.ts:4` — `app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS ?? 1));`
- `backend/utils/rateLimit.ts:19-31` trusts `cf-connecting-ip` whenever a numeric trust-proxy hop > 0 is set.
- **Impact:** If origin is reachable directly or Cloudflare header is spoofable, IP-based strict/global limits can be bypassed.
- **Fix:** Trust the header only when the source IP is a verified Cloudflare/proxy address; otherwise rely on `req.ip` with correct hop count.

#### M3 — CSRF hardening gap; logout is GET `[Confirmed]`
- `backend/utils/jwt.ts:28-42` — production cookies use `sameSite: "none"`, `secure: true`, `httpOnly: true`.
- `backend/middleware/auth.ts:18` accepts bearer or cookie token; `backend/routes/user.route.ts:42` exposes logout as GET.
- **Impact:** Cross-site state changes are easier when auth is cookie-based; GET logout is trivially triggerable.
- **Fix:** CSRF tokens or origin/fetch-metadata checks on cookie-auth mutations; make logout `POST`.

#### M4 — Missing security headers and error detail leakage `[Confirmed]`
- `backend/app.ts` has no `helmet()`; `backend/package.json` has no helmet/csurf/mongo-sanitize dependency.
- HTTP responses observed on the isolated instance: `X-Powered-By: Express`, `Vary: Origin`, `Access-Control-Allow-Credentials: true`, `RateLimit-*` — **no** `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `Referrer-Policy`, `X-Content-Type-Options` `[Measured]`.
- `backend/middleware/error.ts:10,16,22,47,51-54` returns raw `err.message`, duplicate-key field names, and validation messages; `backend/controllers/course.controller.ts:1215,1335-1346` surfaces upstream error messages.
- **Fix:** Add helmet/CSP/HSTS/frame/referrer controls; return safe generic messages with request IDs; log details server-side only.

#### M5 — Admin role update lacks allowlist and cache invalidation `[Confirmed]`
- `backend/controllers/user.controller.ts:807-825` passes `{email, role}` through to `backend/services/user.service.ts:58-65` (`findByIdAndUpdate(..., { role })`).
- `backend/models/user.model.ts:66-69` — `role` is a plain `String` with no enum.
- `backend/middleware/auth.ts:72-89` trusts Redis-cached user, so role changes may be stale.
- **Fix:** Server-side enum (`user`, `admin`, `subject_admin`), audit role changes, invalidate/refresh cache and sessions.

#### M6 — Incomplete upload validation `[Confirmed]`
- `backend/routes/course.route.ts:31-34` and `backend/routes/subject.route.ts:40-43` — multer disk uploads up to 2 GB with no `fileFilter`; controllers check only `mimetype.startsWith("video/")` / PDF (`course.controller.ts:1171-1173`, `subject.controller.ts:461-465`).
- `backend/routes/quiz.route.ts:18,42-45` — memory multer 5/10 MB with no filter; ExcelJS parses the buffer directly (`quiz.controller.ts:561-567`).
- **Impact:** MIME/extension spoofing, parser abuse, storage exhaustion, no magic-byte validation.
- **Fix:** `fileFilter` + magic-byte checks + strict extension allowlist + randomized names + guaranteed cleanup + size/type limits at proxy.

---

### LOW / INFORMATIONAL

- **L1** `GET /test` unauthenticated (`backend/app.ts:107-117`) — fingerprinting only; gate or remove in production.
- **L2** Client-side: no `dangerouslySetInnerHTML`/`eval` sinks found; only `host.innerHTML = ""` in `client/app/utils/VideoPlayer.tsx:330` (safe). Web storage is used for UI/Khalti flow IDs, not tokens `[Confirmed]`.
- **L3** Env hygiene: only `*.env.example` files are tracked now (`git ls-files`). However, `backend/.env` and `client/.env` were committed in earlier commits (`e484924`, `3a6e08d`, `a22d047`) and removed in `2300e50` — consider those secrets compromised and rotate. `backend/.dockerignore` excludes `.env` but **not** `.env.backup` / `.env.before-zoom-update`, while `backend/Dockerfile:12` uses `COPY . .` — backup env files can enter image layers `[Confirmed]`.
- **L4** Deployment env gap: the local `backend/.env` contains Zoom/Khalti/media/DB/Redis variables but **does not contain `ACCESS_TOKEN`, `REFRESH_TOKEN`, or `ACTIVATION_SECRET`**, which are required by `utils/jwt.ts`, `middleware/auth.ts`, and activation helpers. If the deployed server uses this same env file, auth would fail. Deployment-time injection is `[Unknown]` — verify on the host.

---

## 3. IDOR / ownership review (summary)

Endpoints with **confirmed** ownership checks include: user notifications (`userNotification.controller.ts:37-41,82-85`), attempts (`attempt.controller.ts:135-138,289-294`), payments (`payment.controller.ts:503-506,520,600`), chat (`chat.controller.ts:168-175,221-233`), batch subjects (`subject.controller.ts:528,572`), subject-admin content routes via `permissions.ts:70-123`, meeting join/token (`meeting.controller.ts:372,405-460`), and course content (`course.controller.ts:496-540`).

Gaps are listed in H5 and H2. Admin-only routes are admin-only by design but have no per-endpoint rate limit (see `rate-limit-audit.md`).

---

## 4. Positives

- JWT signatures verified with `jwt.verify` in `backend/middleware/auth.ts:27-30` and `backend/socketServer.ts:69-76`.
- Server-side Redis session presence checked on every authenticated request (`middleware/auth.ts:53-70`) and socket connection.
- bcrypt password hashing, cost factor 10 (`models/user.model.ts:107-113`).
- Admin/subject-admin permission middleware (`middleware/auth.ts:94-106`, `middleware/permissions.ts:48-123`).
- One active session per account on login (`user.controller.ts:248-271`).
- Meeting mobile tokens are short-lived, single-use, and bound to user+meeting (`meeting.controller.ts:405-460`).
- No obvious client-side XSS sinks in the reviewed web client.

---

## 5. Recommended priority order

1. Fix H1, H2, H3 immediately (auth bypass / content access / plaintext password).
2. Rotate all secrets previously committed to git; fix `.dockerignore` and secret injection.
3. Add distributed rate limiting (Redis store), edge rate limits, and verified proxy-IP handling.
4. Add entitlement checks to H5; harden payment verification (H6).
5. Add CSRF + security headers; make logout POST; add role enum and cache invalidation.
6. Add SSRF protections and upload validation.
7. Add dependency/SCA scanning and periodic dynamic security testing in staging.
