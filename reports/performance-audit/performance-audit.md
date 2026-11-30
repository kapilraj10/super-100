# Performance & Production Readiness Audit — Super100

**Date:** 2026-11-30  
**Method:** Static inspection of actual source/config + controlled load tests against an isolated local staging instance. No production system or real user data was touched. No application code was modified.

**Labels used throughout:**
- **[Measured]** — observed on the isolated staging instance on the inspected host.
- **[Estimated]** — derived from measured data or source inspection, not directly benchmarked.
- **[Unknown]** — cannot be established from this checkout/host access.

Companion reports: `security-audit.md`, `rate-limit-audit.md`, `load-test-results.md`, `optimization-roadmap.md`.

---

## 1. Project Architecture Summary

### Components

| Layer | Implementation | Evidence |
|---|---|---|
| Web client | Next.js 13.4.13 (App Router), React 18, Tailwind, Redux Toolkit Query, Socket.IO client | `client/package.json`, `client/redux/features/api/apiSlice.ts` |
| Mobile client | Expo 58 / React Native 0.88, expo-router, Socket.IO client | `super100/package.json` |
| API server | Express 4.18, CommonJS TypeScript, cluster primary + **1 worker per CPU core** | `backend/app.ts`, `backend/server.ts:28-41` |
| Routes | 19 routers, **158 `/api/v1` registrations** | `backend/routes/*.ts` |
| Database | MongoDB via Mongoose 7.4; **no explicit pool options** | `backend/utils/db.ts:4-14` |
| Cache/session | Redis (`ioredis` 5): sessions, user cache (7 d), quiz cache (4 h), leaderboard (10 min), OTP/reset throttles, Socket.IO pub/sub | `backend/utils/redis.ts`, `services/*`, `socketServer.ts:18-21,97-109` |
| Real-time | Socket.IO 4.7 with Redis pub/sub across workers; anonymous sockets allowed but no rooms | `backend/socketServer.ts:60-142` |
| Background jobs | `node-cron` in **primary only** (daily notification cleanup, per-minute live-class reminders) | `backend/utils/cron.ts:9-12`, `notification.controller.ts:55-63`, `liveclass.service.ts:97-112` |
| External APIs | Zoom Server-to-Server OAuth, Khalti payments, VdoCipher video, Cloudinary-like media API, Expo Push | `services/zoom.service.ts`, `services/payment.service.ts`, `controllers/course.controller.ts`, `utils/media.ts`, `utils/push.ts` |
| Deployment | Docker Compose (`backend`, `client`), GitHub Actions → GHCR → self-hosted runner `home-server`, `docker compose up -d` | `docker-compose.yml`, `.github/workflows/deploy.yml:44-68` |
| PM2 / Nginx | **Not present in repo** | full-text search; only a stale comment in `client/app/components/Admin/Course/CourseInformation.tsx:20` |

### Communication and middleware order
`app.ts:4` sets `trust proxy`; `:36-63` CORS allowlist; `:69` `express.json({limit:"150mb"})`; `:72` cookieParser; `:73-78` unthrottled health; `:81` global limiter; `:84-105` API routers; `:108-117` `/test`; `:120-127` 404; `:127-136` error handlers.

### Architectural bottlenecks / scalability problems
1. **Worker-per-core model with per-process state:** rate-limit counters and Zoom OAuth token cache are per worker; only sessions/cache/socket fan-out are shared via Redis `[Confirmed]`.
2. **No explicit DB pool caps:** primary + N workers each create Mongoose pools with driver defaults `[Confirmed]`.
3. **No transaction boundary** across multi-collection payment, order, chat, subject cascade, and account deletion flows `[Confirmed]`.
4. **Heavy request shapes:** 150 MB JSON body, 2 GB multer uploads, unbounded admin list endpoints, dashboard issuing 7 parallel DB operations including a cold full leaderboard aggregate `[Confirmed]`.
5. **Bcrypt cost 10 on every login** is the dominant CPU cost; measured login throughput saturated at ~32–34 RPS on this host `[Measured]`.
6. **No CDN/cache layer config in repo** for static/media; course cache writes include 7-day TTL and some writes with **no TTL** (`course.controller.ts:342`) `[Confirmed]`.
7. **No queue for fan-out work:** notifications, pushes, and mirror rebuilds run inline/in cron loops `[Confirmed]`.
8. **Deploy target unknown** — production host sizing, Cloudflare rules, and Nginx/edge config are not in the repository `[Unknown]`.

---

## 2. API Rate Limit Report (summary)

Full endpoint-by-endpoint table: `rate-limit-audit.md`.

| Limiter | Actual config | Scope | Store |
|---|---|---|---|
| Global | 1000 requests / 15 min (`RATE_LIMIT_GLOBAL_MAX/WINDOW_MS`) | Verified user ID else client IP; all `/api/v1` + `/test` + 404 | In-memory, per worker |
| Strict | 10 / 15 min (`RATE_LIMIT_STRICT_MAX/WINDOW_MS`) on 6 auth routes only | IP + email/phone/token-hash | In-memory, per worker |
| OTP / reset throttles | 4 OTP/hour, 3 fails/5 min → 30 min lock; 5 resets/hour | Redis key per email | Redis (distributed) |

- `GET /` is **unlimited** (registered before global limiter).
- No API-key limiting; no Redis store for `express-rate-limit`; no rate-limit dependency (`rate-limit-redis`) installed.
- Effective limits multiply by worker count across connections `[Estimated]`; with a single keep-alive connection, measured 429s appeared exactly at 10 (strict) and 1000 (global) `[Measured]`.
- Unprotected-beyond-global high-risk endpoints: VdoCipher OTP/resolve, payment initiation/submit, uploads, refresh token, chat writes, quiz attempts, all admin CRUD/analytics.

---

## 3. Security Audit (summary)

Full details and severity-ranked findings: `security-audit.md`.

| Severity | Findings |
|---|---|
| **High** | Unauthenticated session revocation via `jwt.decode` in logout (`user.controller.ts:360-408`); unauthenticated VdoCipher OTP/resolve (`course.route.ts:99,104`); plaintext password in activation JWT (`auth.helper.ts:134-145`); no refresh-token rotation + 1200-day default TTL; course progress/Q&A IDOR and full-course leakage (`course.controller.ts:730,757,867,922`); Khalti pidx binding/replay gaps |
| **Medium** | SSRF via media URL fetch (`utils/media.ts:46-53`); `CF-Connecting-IP` trust (`rateLimit.ts:19-31`); cookie CSRF + GET logout; no security headers / error detail leakage; role string without enum and stale cached role; upload MIME-only validation |
| **Low/Info** | `/test` route; env files previously committed and removed (rotate secrets); `.dockerignore` misses backup env files; local `backend/.env` lacks `ACCESS_TOKEN`, `REFRESH_TOKEN`, `ACTIVATION_SECRET` — deployed injection `[Unknown]` |

Positives: JWT signature verification, Redis session checks, bcrypt cost 10, role/permission middleware, one active session per account, single-use meeting tokens, no obvious client XSS sinks.

---

## 4. Database Performance Report

### Connection pooling and configuration
- `backend/utils/db.ts:8` — `mongoose.connect(dbUrl)` with **no options**; no `maxPoolSize`, `minPoolSize`, timeouts, or `autoIndex: false` `[Confirmed]`.
- Primary + 4 workers each open their own pool (5 pools on this host) `[Measured/Estimated]`.
- Retry is an unbounded 5-second recursion (`utils/db.ts:11-14`).
- Legacy duplicates `util/db.ts`, `util/redis.ts` are dead code.
- No transactions (`startSession`/`withTransaction`) anywhere in the repository `[Confirmed]`.
- **Measured on the synthetic staging DB (1,200 users / 600 attempts):** cold leaderboard aggregation scanned all 600 attempts (3 ms via `explain`, 9 ms via profiler) with **no index keys used**; `quizzes.find({isActive:true,category})` used `isActive_1_createdAt_-1` and examined 20 docs for 10 results (missing `category` in the index); `users.email` and `attempts.{userId,status,createdAt}` queries used their indexes correctly `[Measured]`. See `load-test-results.md §6`.

### Priority missing indexes (validate with `explain("executionStats")` before rollout)

```js
// payments
db.payments.createIndex({ createdAt: -1 })
db.payments.createIndex({ status: 1, createdAt: -1 })
db.payments.createIndex({ userId: 1, status: 1, createdAt: -1 })
db.payments.createIndex({ userId: 1, planId: 1, type: 1, status: 1 })
db.payments.createIndex({ userId: 1, courseId: 1, status: 1 })
// subscriptions
db.subscriptions.createIndex({ userId: 1, status: 1, endDate: -1 })
db.subscriptions.createIndex({ userId: 1, status: 1, createdAt: -1 })
// attempts
db.attempts.createIndex({ userId: 1, status: 1, createdAt: -1 })
db.attempts.createIndex({ quizId: 1, status: 1, score: -1 })
db.attempts.createIndex({ userId: 1, quizId: 1, status: 1, createdAt: -1 })
// quizzes
db.quizzes.createIndex({ isActive: 1, createdAt: -1 })
db.quizzes.createIndex({ isActive: 1, category: 1, examType: 1, createdAt: -1 })
// notifications / chat / users / courses
db.notifications.createIndex({ userId: 1, createdAt: -1 })
db.notifications.createIndex({ userId: 1, status: 1, createdAt: -1 })
db.conversations.createIndex({ participants: 1, updatedAt: -1 })
db.messages.createIndex({ conversationId: 1, createdAt: 1 })
db.users.createIndex({ "courses.courseId": 1 })
db.users.createIndex({ "subjects.courseId": 1, "subjects.subject": 1 })
db.courses.createIndex({ createdAt: -1 })
db.courses.createIndex({ quizzes: 1 })
// liveclasses, analytics, smaller admin collections — see static audit notes
```

### Slow-query hot spots `[Confirmed]`
- `payment.controller.ts:687-709` — unanchored case-insensitive regex across users/courses/plans + `$or`, then fixed `limit(200)` with no paging.
- `payment.controller.ts:757-769` — full-collection revenue `$group` with no date window.
- `services/course.service.ts:255-262`, `user.service.ts:49`, `quiz.controller.ts:339`, `notification.controller.ts:11-12`, `chat.controller.ts:130-139` — unbounded full-document list queries.
- `dashboard.controller.ts:21-54` — 7 parallel operations including `QuizModel.find({isActive:true})` with full question arrays and `computeLeaderboard()` (cold path aggregates + hydrates users).
- `utils/analytics.generator.ts:15-39` — 12 sequential `countDocuments()` calls per analytics request.
- `services/liveclass.service.ts:97-119` — per-minute cron loops every due class and fans out users/notifications/pushes.
- N+1/write amplification: `services/subject.service.ts:120-125` mirror rebuilds, `middleware/permissions.ts:21-40` DB read on every admin request, `chat.controller.ts:267-283` per-participant pushes, `quiz.controller.ts:727-757` per-quiz `create`.
- Regex email search (`user.controller.ts:671-673`) cannot use the exact-case unique index; normalize to lowercase field.

### Transactions / locking / pagination
- No transactions; notable partial-state risks: payment approval (`payment.controller.ts:788-834`), order creation (`:149-184`, un-awaited `newOrder`), account deletion (`user.controller.ts:871-904`), subject cascades, chat send.
- Pagination good in a few places (`userNotification.controller.ts:11-17`, `attempt.controller.ts:363-376`, `study.controller.ts:298-311`) but absent in most admin lists.
- No locking analysis beyond absence of transactions `[Unknown]`.

### Backup and recovery
- Migration-specific backup/rollback collection only (`docs/SUBJECTS.md:30-35`, `scripts/migrate-subjects.ts:18-28,184-199`).
- **No scheduled backup, PITR, retention, or restore drill config found** `[Confirmed]`.

---

## 5. Infrastructure Capacity

| Resource | Inspected value |
|---|---|
| CPU | Intel i5-6300U, 2 cores / 4 threads, 2.4 GHz |
| RAM | 14 GiB total; 6.8 GiB available at test time; 4 GiB swap |
| Disk | 937 GiB NVMe, 589 GiB free |
| Node processes | 1 cluster primary + 4 workers (per-core forking) |
| Docker limits | None on `mongodb` (Memory=0, NanoCpus=0); Compose file has no `mem_limit`/`cpus`/healthchecks |
| MongoDB | Local container on 27017; existing `lms` DB present and untouched; no explicit pool caps |
| Redis | Local server, DB 15 used for tests; `maxmemory 0`, `noeviction`, ~2 MB used |
| Nginx / PM2 | Not in repo |
| Cloudflare | Only inferred from `cf-connecting-ip` handling; actual rules `[Unknown]` |
| Deploy host | Self-hosted runner `home-server`, `/home/kapil/apps/Elearning`; not reachable from this checkout `[Unknown]` |

**Realistic capacity of this host based on measurements:** ~100 concurrent active API users with sub-second P95; 250 users is degraded; 1000 active users fails. WebSocket-only connections are much cheaper: 1000 sockets connected with zero failures `[Measured]`.

---

## 6. Load Testing Results

Full methodology, scripts, raw summaries and logs: `load-test-results.md`.

Summary `[Measured]` (mixed workload, 60 s runs, rate limits raised to isolate infrastructure):

| VUs | RPS | Avg ms | P95 ms | P99 ms | Errors |
|---:|---:|---:|---:|---:|---:|
| 50 | 164 | 104 | 298 | 823 | 0% |
| 100 | 208 | 278 | 848 | 1,979 | 0% |
| 250 | 222 | 907 | 2,448 | 8,171 | 0% |
| 500 | 154 | 2,977 | 7,812 | 37,992 | 0% (but unacceptable latency) |
| 1,000 | 83 | 10,170 | 59,960 | 60,058 | 16.5% (timeouts + 5-min token expiry) |

Login-only throughput saturated at ~32–34 RPS (bcrypt), reaching 14.7% timeouts at 1000 VUs. WebSocket: 100/250/500/1000 sockets all connected, P95 connect 192/599/769/1,173 ms. A repeat 100-VU mixed run produced 178.5 RPS, avg 357 ms, P95 1,180 ms, 0 errors (original run: 207.8 RPS, avg 278 ms, P95 848 ms) — **run-to-run variance puts 100 VUs right at the 1 s P95 boundary** `[Measured]`. Small 68-byte uploads against a local mock media API averaged 19 ms sequential / 72 ms at concurrency 10, all HTTP 201 `[Measured]`; real media latency is `[Unknown]`.

**Scenario estimates (target scenarios, not assumed supported capacity):**

| Scenario | Concurrent active users | CPU | RAM | DB load | Avg / P95 | Bottleneck | Risk |
|---|---:|---|---|---|---|---|---|
| Normal | 50 | ~124% of 400% `[Measured]` | 1.75 GB `[Measured]` | Mongo ~38% `[Measured]` | 104 / 298 ms `[Measured]` | Dashboard aggregate | Low |
| Moderate | 100 | ~152% `[Measured]` | 1.97 GB `[Measured]` | Mongo ~49% `[Measured]` | 278 / 848 ms `[Measured]` | API + DB concurrency | Low–Medium |
| Heavy | 250 | ~175% `[Measured]` | 2.62 GB `[Measured]` | Mongo ~64% `[Measured]` | 907 / 2,448 ms `[Measured]` | CPU + unbounded queries | High (degraded) |
| High | 500 | ~190% `[Measured]` | 2.64 GB `[Measured]` | Mongo ~60% `[Measured]` | 2,977 / 7,812 ms `[Measured]` | CPU + queueing | Very high |
| Very high | 1,000 | ~202% `[Measured]` | 2.32 GB `[Measured]` | Mongo ~19% (throughput collapse) `[Measured]` | 10,170 / 59,960 ms `[Measured]` | Saturation + timeouts | Critical |
| Extreme | 5,000 | Not tested `[Unknown]` | `[Unknown]` | `[Unknown]` | `[Unknown]` | Would require multi-node architecture `[Estimated]` | Unavailable on current host `[Estimated]` |

---

## 7. Maximum Stable Concurrent Users

- **Maximum stable (zero errors, near 1 s P95): 100 concurrent active users** — P95 was 848 ms in one run and 1,180 ms in a repeat `[Measured]`.
- **Maximum error-free but degraded: 250 concurrent active users** (P95 2.45 s) `[Measured]`.
- **Concurrent WebSockets:** 1000 connected successfully `[Measured]`; 5000 untested `[Unknown]`.
- These numbers include a co-located load generator on a 4-thread client laptop; an isolated generator would likely improve them, but that is **not measured**.

---

## 8. Estimated Crash Threshold

- Interactive latency becomes unacceptable at **~250 active users** (P95 > 2 s) `[Measured]`.
- Timeouts begin at **~500 users** for login and become systemic at **1000 users** (14.7–16.5% failures, ~60 s stalls) `[Measured]`.
- HTTP 429 thresholds with real config: 10 login attempts / 15 min per IP+email, and 1000 requests / 15 min per IP-or-user, per worker `[Measured]`.
- **No HTTP 5xx was observed** — the failure mode is latency/timeouts and rate limiting, not crashes `[Measured]`.
- DB connection exhaustion was not observed; pool limits are defaults `[Unknown]`.
- Approximate crash threshold on this host: **between 500 and 1000 concurrent active API users**, first bottleneck CPU/bcrypt + dashboard aggregation, then DB query load `[Estimated from measured data]`.

---

## 9. Critical Bottlenecks

1. **CPU-bound login (bcrypt cost 10)** — ~32 RPS ceiling on 4 vCPUs shared with the generator `[Measured]`.
2. **Dashboard endpoint** — 7 parallel DB operations, cold full leaderboard aggregate, full quiz documents `[Confirmed/Measured]`.
3. **In-memory per-worker rate limiting** — limits not shared; 429 behavior varies by connection distribution `[Confirmed/Measured]`.
4. **Unbounded list queries / missing compound indexes** — payment, user, course, quiz, notification, chat, analytics `[Confirmed]`.
5. **No transactions/idempotency** in payment and order flows — correctness risk under concurrency `[Confirmed]`.
6. **No pool sizing / timeouts** on Mongoose; 5 pools on this host with defaults `[Confirmed]`.
7. **Inline fan-out work** (notifications, pushes, mirror rebuilds) blocks request paths/cron `[Confirmed]`.
8. **5-minute access tokens** without refresh in test clients cause 401s in long sessions (real clients must refresh) `[Measured]`.

---

## 10. Recommended Production Configuration

| Area | Recommendation | Rationale |
|---|---|---|
| App workers | Pin worker count via `WEB_CONCURRENCY` / explicit fork count; do not blindly fork per core on large hosts | Current per-core forking creates many pools/rate-limit states |
| DB pool | `mongoose.connect(url, { maxPoolSize: 10, minPoolSize: 1, serverSelectionTimeoutMS: 5000, connectTimeoutMS: 10000, socketTimeoutMS: 30000, waitQueueTimeoutMS: 5000, autoIndex: false })` per worker; build indexes via migration | Prevent pool explosion and startup index builds |
| Rate limiting | Redis-backed store + Cloudflare edge rules; verified proxy IP; per-route strict limits from `rate-limit-audit.md` | Distributed enforcement, bypass resistance |
| Redis | Dedicated instance/cluster, `maxmemory` with `allkeys-lru` for cache keys, persistence for session keys, separate DBs/keyspaces | Current `maxmemory 0` risks unbounded growth |
| Containers | Set `cpus`/`mem_limit` or `deploy.resources`; healthchecks; non-root user | Compose currently unbounded |
| Proxy/edge | Nginx or Cloudflare with TLS, HSTS, CSP, body-size limits aligned to 150 MB/2 GB upload routes, request timeouts | No security headers present |
| Auth | Refresh rotation, shorter session TTL, 5-min access token with automatic client refresh, bcrypt cost tuned/benchmarked (or Argon2id) | Login is the CPU ceiling |
| Jobs/queues | Move notification/push/mirror/email work to a queue (BullMQ) with bounded concurrency | Inline fan-out blocks requests |
| Caching/CDN | CDN for media/static; cache public course/quiz projections with short TTL and explicit invalidation | Current 7-day/no-TTL cache writes |
| Observability | APM (OpenTelemetry), MongoDB profiler/slow query log, Redis metrics, p95/p99 dashboards, alerts on 429/5xx/CPU | No monitoring config found |
| Backups | Scheduled MongoDB backups/PITR with documented restore drills | Only migration-specific backups exist |
| Deploy env | Inject `ACCESS_TOKEN`, `REFRESH_TOKEN`, `ACTIVATION_SECRET` explicitly; rotate secrets historically committed | Local env file lacks these names |

---

## 11. Final Capacity Summary

| Metric | Result |
|---|---|
| Current server capacity | **Measured on inspected local host:** 4 vCPU / 14 GiB RAM, 4 Node workers, stable mixed throughput ~164–208 RPS; deployed server capacity **Unknown** |
| Maximum stable concurrent users | **Measured:** 100 active API users (P95 848 ms, 0 errors); 250 error-free but P95 2.45 s |
| Maximum tested RPS | **Measured:** 221.5 RPS (mixed, 250 VUs); login-only ceiling ~34 RPS |
| Average response time | **Measured:** 104 ms @50 VUs, 278 ms @100 VUs, 907 ms @250 VUs |
| P95 response time | **Measured:** 298 / 848 / 2,448 ms @50 / 100 / 250 VUs |
| P99 response time | **Measured:** 823 / 1,979 / 8,171 ms @50 / 100 / 250 VUs |
| Error rate | **Measured:** 0% through 500 mixed VUs; 16.5% @1000 mixed; 14.7% @1000 login; no 5xx |
| Measured DB query latency | **Measured (synthetic DB):** cold leaderboard aggregate 9 ms avg / 9 ms P95 with COLLSCAN; user+status attempt query 1 ms; quiz category filter examined 20 docs for 10 rows; production data volume `[Unknown]` |
| Measured upload latency | **Measured (68-byte PNG, local mock media):** 19 ms avg sequential, 72 ms avg at 10 concurrent, 100% HTTP 201; real media service `[Unknown]` |
| Current API rate limit | **Actual config:** 1000/15 min global (per worker, IP-or-user) + 10/15 min strict on 6 auth routes (per worker, IP+identifier); Redis throttles for OTP/reset |
| Main crash bottleneck | **Identified:** CPU saturation from bcrypt + dashboard aggregation, amplified by co-located generator; next wall is unbounded DB queries and non-distributed rate limits |
| Recommended capacity | **Evidence-based:** keep ≤100 active concurrent users on current host; 250 only with degraded latency accepted; scale horizontally before targeting 1000+ |

---

## Direct answer

**How many real-time concurrent users can this project safely support on its current infrastructure?**

On the host actually inspected (4 vCPU, 14 GiB RAM, 4 Node workers, co-located load generator), the safe limit is **about 100 concurrent active users** with zero errors and P95 between 0.85 s and 1.18 s across two runs — i.e. borderline, not a comfortable margin **[Measured]**. Up to **250** concurrent users stayed error-free but with P95 ≈ 2.45 s (degraded) **[Measured]**. Around **500** users latency becomes unacceptable, and at **1,000** active users the API effectively breaks (P95 ≈ 60 s, ~16% failures) **[Measured]**. Concurrent idle WebSocket users are much cheaper — **1,000 sockets connected successfully** **[Measured]**. The production deployment host is **Unknown**, so these numbers should not be assumed to apply there without a repeat test.

**What needs to be upgraded:**

- **For 1,000 concurrent active users:** dedicated load generator; at least **8–16 vCPU / 16–32 GiB RAM** across 2–4 app instances behind a load balancer; Redis-backed distributed rate limiting; explicit Mongoose pool caps; the compound indexes and pagination listed above; move fan-out/email/push to a queue; add CDN caching and correct refresh-token handling. Target ≤300 ms P95 for dashboard after optimization **[Estimated]**.
- **For 5,000 concurrent users:** **4–8 app nodes** (8 vCPU each) with autoscaling; managed MongoDB replica set with read replicas and verified indexes (or sharding if data volume warrants); Redis Cluster/sentinel; edge rate limiting and WAF; dedicated WebSocket gateway nodes using the existing Redis pub/sub; object storage + CDN for uploads/media; queue workers with backpressure; full APM and query profiling **[Estimated]**.
- **For 10,000 concurrent users:** **10–20 app nodes** across multiple AZs; sharded MongoDB or a managed clustered database with read preference and connection pooling per node; Redis Cluster; separate WS fleet; Kafka/BullMQ-based async processing; CDN/WAF with strict per-IP and per-user limits; autoscaling policies driven by CPU, queue depth and P95; chaos/load testing before each release **[Estimated]**.
- **Non-negotiable before any scale-up:** fix the high-severity security findings (unauthenticated logout/session revoke, unauthenticated VdoCipher OTP, plaintext password in activation token, IDOR course gaps, Khalti replay binding), since scaling amplifies abuse.
