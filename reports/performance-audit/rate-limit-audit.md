# API Rate Limit Audit — Super100

Scope: all 158 `/api/v1` route registrations plus app-level routes in `backend/app.ts`, `backend/utils/rateLimit.ts`, all `backend/routes/*.ts`, Redis auth helpers and password-reset helpers. No `.env` values reproduced. **Measured** values come from the isolated staging instance on 2026-11-30; **Estimated** values are source-derived; **Unknown** where deployment config was unavailable.

---

## 1. Actual limiter configuration

| Limiter | Configured limit | Keying | Store | Source |
|---|---|---|---|---|
| `globalLimiter` | `RATE_LIMIT_GLOBAL_MAX` default **1000 / 15 min** (`900000 ms`) | Verified access-token `decoded.id` → `user:<id>`; otherwise `ip:<clientIp>` | **In-memory MemoryStore, per process** | `utils/rateLimit.ts:14-15,82-92` |
| `strictLimiter` | `RATE_LIMIT_STRICT_MAX` default **10 / 15 min** | `strict:<ip>` or `strict:<ip>:email:<email>` / `phone:<phone>` / `token:<sha256-prefix>` | **In-memory MemoryStore, per process** | `utils/rateLimit.ts:16-17,94-105` |
| Redis OTP throttle | 60 s cooldown; **4 requests/hour** total; 1 h spam lock; 3 failures/5 min → 30 min lock | Redis key per normalized email | Redis (distributed) | `utils/auth.helper.ts:37-43,45-186` |
| Redis password-reset throttle | 60 s cooldown; **5 requests/hour** | Redis key per normalized email | Redis (distributed) | `utils/passwordReset.ts:8-49` |

Additional facts:
- `globalLimiter` is mounted **before** all `/api/v1` routers (`app.ts:81-105`). `GET /` is registered before it and is **unlimited** (`app.ts:73`); `/test` and the catch-all 404 are limited.
- `strictLimiter` is applied to exactly **6** routes (`routes/user.route.ts:28-38`): registration, activation, OTP resend, login, forgot-password, reset-password. Those consume both G and S buckets.
- `app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS ?? 1))` (`app.ts:4`); `clientIp()` prefers `cf-connecting-ip` when trust proxy is enabled (`utils/rateLimit.ts:19-31`). Spoof risk documented in `security-audit.md` M2.
- `server.ts:28-41` forks **one worker per CPU core** (4 on this host). Each worker has its own limiter counters; no `rate-limit-redis` dependency exists. Effective cap ≈ configured limit × worker count when requests are spread over connections `[Estimated]`.
- Worker restarts reset counters (`server.ts:37-41`).

### Measured verification (isolated staging, default limits)

| Test | Result |
|---|---|
| 15 sequential `POST /login` with same IP+email (wrong password), single k6 VU/keep-alive | First **429 at iteration 10** (10 accepted), `Retry-After: 877` `[Measured]` |
| 1100 sequential `GET /test` from one IP, single k6 VU/keep-alive | First **429 at iteration 1000**; 100 of 1100 blocked (9.09%) `[Measured]` |
| Rate limit headers | `RateLimit-Policy: 1000;w=900`, `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `Retry-After` `[Measured]` |
| Redis-backed OTP/password reset throttles | Config present in source; not dynamically exercised `[Unknown]` |

---

## 2. Legend

- **G** = globalLimiter only (1000/15 min per IP-or-user, per worker)
- **G+S** = globalLimiter plus strictLimiter (10/15 min per IP+identifier, per worker)
- **G+R-OTP** / **G+R-PR** = globalLimiter plus Redis email throttle
- All paths are prefixed `/api/v1`.
- “Risk” assumes an authenticated or public attacker on the open internet, not a trusted LAN.

---

## 3. Endpoint inventory and recommendations

### App-level (`backend/app.ts`)

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| `GET /` | None (registered before limiter) | — | Low (static health) | 300/min per IP |
| `GET /test` | G | IP/user | Low (fingerprinting) | Remove in production |
| `ALL /*` (404) | G | IP/user | Low | Keep G |

### `user.route.ts`

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| POST `/registration` | G+S+R-OTP | IP+email+Redis email | High (account flooding) | 3/hour per IP+email, distributed |
| POST `/activate-user` | G+S | IP+token hash | High (OTP brute force) | 10/15 min distributed + 3-fail lock (present in Redis helper) |
| POST `/resend-activation-otp` | G+S+R-OTP | IP+token+Redis email | High | 3/hour per email |
| POST `/login` | G+S | IP+email | **High** (credential stuffing; no account lockout) | 5/15 min per IP+email + 10/hour per IP, distributed; account lockout after 5 failures |
| POST `/forgot-password` | G+S+R-PR | IP+email+Redis email | High | 3/hour per email |
| POST `/reset-password` | G+S | IP+token hash | High | 10/15 min per IP+token |
| GET `/refreshtoken` | G | verified user/IP | Medium (token replay; no rotation) | 60/min per user |
| GET `/logout` | G | IP/user | Medium (unauth session-revoke bug, see security audit H1) | Make POST; 30/min per user |
| GET `/me` | G | user | Low | 300/min per user |
| POST/PUT/DELETE `/push-token` | G | user | Low | 60/min per user |
| PUT `/update-user-info` | G | user | Low | 60/min per user |
| PUT `/update-user-password` | G | user | **High** (credential change) | 5/hour per user + re-auth |
| PUT `/update-user-avatar` | G | user | Medium (SSRF via media fetch) | 20/hour per user |
| GET `/get-users` | G | admin | Medium (bulk PII, no pagination) | 120/min per admin |
| PUT `/update-user` | G | admin | High (role change) | 30/hour per admin + audit |
| DELETE `/delete-user/:id` | G | admin | High | 30/hour per admin |
| GET/DELETE `/admin/users/:id/sessions[...]` | G | admin | Medium | 60/min per admin |
| DELETE `/delete-my-account` | G | user | High | 5/hour per user + confirmation |

### `course.route.ts`

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| POST `/create-course` | G | admin | Medium | 60/hour per admin |
| POST `/upload-course-video` | G | admin (2 GB multer) | **High** (storage/bandwidth abuse) | 10/hour per admin + quota |
| PUT `/edit-course/:id` | G | admin | Medium | 120/hour per admin |
| GET `/get-course/:id` | G | public/IP | Medium (cached full course) | 300/min per IP |
| GET `/get-courses` | G | public/IP | Medium (unbounded list) | 120/min per IP |
| GET `/get-subjects` | G | public/IP | Low | 300/min per IP |
| GET `/get-admin-courses` | G | admin | Medium | 120/min per admin |
| GET `/get-course-content/:id` | G | user | Low/Medium | 120/min per user |
| GET `/get-course-resources/:id` | G | optional auth/IP | Medium | 120/min per IP |
| GET `/my-courses` | G | user | Low | 300/min per user |
| GET `/get-course-progress/:id` | G | user | Medium (IDOR, see H5) | 120/min per user |
| PUT `/update-course-progress/:id` | G | user | Medium (IDOR/write) | 60/min per user |
| PUT `/add-question` | G | user | Medium (IDOR + full course leak) | 30/hour per user |
| PUT `/add-answer` | G | user | Medium (IDOR + full course leak) | 30/hour per user |
| PUT `/add-review/:id` | G | user | Low | 20/hour per user |
| PUT `/add-reply` | G | admin | Low | 120/hour per admin |
| POST `/getVdoCipherOTP` | G | **public IP** | **Critical** (paid media OTP with server secret) | Require auth; 10/hour per user |
| POST `/resolve-video-url` | G | optional auth/IP | **High** | Require auth; 30/hour per user |
| DELETE `/delete-course/:id` | G | admin | High | 30/hour per admin |

### `order.route.ts`, `subscription.route.ts`, `payment.route.ts`

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| POST `/create-order` | G | user | High (payment spam) | 10/hour per user |
| GET `/get-orders` | G | admin | Medium | 120/min per admin |
| POST `/payment/initiate-khalti` | G | user | **High** (external payment API abuse) | 10/hour per user |
| GET `/plans` | G | public/IP | Low | 300/min per IP |
| GET `/subscription` | G | user | Low | 300/min per user |
| POST `/subscription/initiate-khalti` | G | user | High | 10/hour per user |
| POST `/create-subscription` | G | user | High | 10/hour per user |
| POST `/create-plan`, PUT `/edit-plan/:id`, DELETE `/delete-plan/:id` | G | admin | Medium | 60/hour per admin |
| GET `/get-payment-methods` | G | public | Low | 300/min per IP |
| POST `/admin/create-payment-method` | G | admin | Medium | 60/hour per admin |
| GET `/admin/get-payment-methods` | G | admin | Low | 120/min per admin |
| PUT `/admin/update-payment-method/:id`, DELETE `/admin/delete-payment-method/:id` | G | admin | High | 30/hour per admin |
| POST `/submit-payment` | G | user | **High** (replay/double submit) | 10/hour per user + idempotency key |
| GET `/my-payments`, `/payments/:id`, `/payment-status/:courseId`, `/payment-status-plan/:planId` | G | user | Low | 300/min per user |
| GET `/admin/get-payments` | G | admin | Medium | 120/min per admin |
| POST `/admin/approve-payment/:id`, `/admin/reject-payment/:id` | G | admin | High (access grant) | 120/hour per admin + dual control |
| DELETE `/admin/delete-payment/:id` | G | admin | High | 30/hour per admin |

### `quiz.route.ts`, `attempt.route.ts`

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| GET `/get-quizzes`, `/get-quiz-categories`, `/get-quiz/:id` | G | public/IP | Medium (cached lists; cold-path DB load) | 300/min per IP |
| POST `/create-quiz`, PUT `/edit-quiz/:id`, DELETE `/delete-quiz/:id` | G | admin | Medium | 120/hour per admin |
| GET `/get-admin-quizzes` | G | admin | Medium | 120/min per admin |
| POST `/upload-quiz-image` | G | admin (5 MB) | Medium | 60/hour per admin |
| POST `/bulk-import-quiz` | G | admin (10 MB, parser) | Medium/High | 10/hour per admin |
| GET `/quiz-template` | G | admin | Low | 60/hour per admin |
| POST `/start-attempt` | G | user | Medium (DB-heavy) | 60/hour per user |
| POST `/attempts/:id/submit` | G | user | Medium (grade manipulation) | 60/hour per user |
| GET `/attempts/:id`, `/my-attempts` | G | user | Low | 300/min per user |

### `dashboard.route.ts`, `analytics.route.ts`, `leaderboard.route.ts`

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| GET `/my-dashboard` | G | user | Medium (7 parallel DB ops) | 120/min per user |
| GET `/my-analytics` | G | user | Medium | 60/min per user |
| POST `/study-session` | G | user | Medium (write + activity upsert) | 60/hour per user |
| GET `/study-sessions`, `/mock-tests` | G | user | Low | 300/min per user |
| POST `/mock-tests`, DELETE `/mock-tests/:id` | G | user | Low | 120/hour per user |
| GET `/user-study/:userId` | G | admin | Medium | 120/min per admin |
| GET `/admin/study-overview`, `/admin/study-sessions` | G | admin | Medium (heavy aggregation) | 30/min per admin |
| GET `/get-users-analytics`, `/get-orders-analytics`, `/get-courses-analytics` | G | admin | Medium (12 sequential counts each) | 30/min per admin |
| GET `/leaderboard` | G | optional auth/IP | Medium (cold full aggregate) | 120/min per IP |
| GET `/leaderboard-categories`, `/cee-rankers` | G | public/IP | Low | 300/min per IP |
| GET `/admin/cee-rankers` | G | admin | Low | 120/min per admin |
| POST `/admin/cee-ranker`, PUT `/admin/cee-ranker/:id`, DELETE `/admin/cee-ranker/:id` | G | admin | Medium | 60/hour per admin |

### `notification.route.ts`, `notificationUser.route.ts`, `layout.route.ts`, `popup.route.ts`, `about.route.ts`, `routine.route.ts`

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| GET `/get-all-notifications`, PUT `/update-notification/:id` | G | admin | Medium | 120/min per admin |
| GET `/get-my-notifications` | G | user | Low | 300/min per user |
| PUT `/update-my-notification/:id`, DELETE `/delete-my-notification/:id` | G | user | Low | 120/hour per user |
| PUT `/mark-all-notifications-read` | G | user | Medium (bulk write) | 30/hour per user |
| POST `/create-layout`, PUT `/edit-layout` | G | admin | Medium | 60/hour per admin |
| GET `/get-layout/:type` | G | public | Low | 300/min per IP |
| GET `/active-popup`, GET `/admin/popups` | G | public/admin | Low | 300/min per IP |
| POST `/create-popup`, PUT `/popup-status/:id`, DELETE `/delete-popup/:id` | G | admin | Medium | 60/hour per admin |
| GET `/about` | G | public | Low | 300/min per IP |
| PUT `/admin/about` | G | admin | Medium | 60/hour per admin |
| GET `/admin/team-members` | G | admin | Low | 120/min per admin |
| POST `/admin/team-member`, PUT `/admin/team-member/:id`, DELETE `/admin/team-member/:id` | G | admin | Medium | 60/hour per admin |
| GET `/routines` | G | user | Low | 300/min per user |
| GET `/admin/routines` | G | admin | Low | 120/min per admin |
| POST `/admin/routine`, PUT `/admin/routine/:id`, DELETE `/admin/routine/:id` | G | admin | Medium | 60/hour per admin |

### `meeting.route.ts`, `chat.route.ts`

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| POST `/meetings` | G | admin-panel | High (Zoom API cost) | 60/hour per admin |
| GET `/meetings` | G | user | Low | 300/min per user |
| PUT `/meetings/:id`, DELETE `/meetings/:id` | G | admin-panel | High (Zoom API) | 60/hour per admin |
| POST `/meetings/:id/join` | G | joinAuth (mobile token or user) | High (Zoom token minting) | 30/min per user |
| POST `/meetings/:id/mobile-token` | G | user | High | 30/hour per user |
| GET `/chat-mentor`, `/chat-mentors` | G | user | Low | 300/min per user |
| POST `/conversation`, POST `/conversation/message` | G | user | Medium (spam/storage) | 60/hour per user |
| GET `/conversations`, `/conversation/:id/messages` | G | user | Low/Medium | 120/min per user |
| DELETE `/conversation/message/:id`, DELETE `/conversation/:id` | G | admin | Medium | 120/hour per admin |

### `subject.route.ts`

| Endpoint | Current Limit | Limit Type | Risk | Recommended Limit |
|---|---|---|---|---|
| GET `/admin/me/permissions` | G | user | Low | 300/min per user |
| GET `/admin/subjects` | G | admin-panel | Medium | 120/min per admin |
| POST `/admin/subjects`, PUT/DELETE `/admin/subjects/:subjectId` | G | super-admin | Medium | 60/hour per admin |
| GET `/admin/subjects/:subjectId/content`, PUT `/admin/subjects/:subjectId/reorder` | G | subject access | Medium | 120/hour per admin |
| POST `/admin/subjects/:subjectId/upload` | G | subject access (2 GB) | **High** | 10/hour per admin + quota |
| POST/PUT/DELETE chapter/content routes | G | subject access | Medium | 120/hour per admin |
| GET `/admin/subject-admins`, POST, PUT, DELETE | G | super-admin | High (permission grants) | 30/hour per admin |
| GET `/batches/:id/subjects`, `/batches/:id/subjects/:subjectId` | G | optional auth/IP | Low/Medium | 120/min per IP |

---

## 4. Conclusions

1. **Only 6 of 158 API registrations have an additional per-endpoint limiter.** Everything else relies on `globalLimiter`, which is in-memory and per-worker.
2. Rate-limit state is **not distributed**; Redis is used for sessions/OTP/password-reset throttles but **not** for `express-rate-limit`.
3. No API-key-based limiting exists; keying is user-id (verified access token) or client IP.
4. Highest-abuse endpoints with only the global limit: public VdoCipher OTP/resolve, payment initiation/submit, upload endpoints, token refresh, chat writes, quiz attempts, and all admin CRUD/analytics.
5. Recommended target: Redis-backed `express-rate-limit` store (e.g., `@upstash/ratelimit` or `rate-limit-redis`) plus edge (Cloudflare) rules, per-route strict limits on the table above, and verified proxy-IP handling.

Scripts used for the measured checks: `k6-rate-limit.js`, `k6-global-limit.js` in this directory.
