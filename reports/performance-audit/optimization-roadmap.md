# Optimization Roadmap — Super100

**Basis:** source audit + measured load tests (see `performance-audit.md`, `load-test-results.md`). Impact and difficulty are `[Estimated]` from the measured bottlenecks. No production code was changed.

---

## 1. Priority matrix

| # | Action | Category | Impact | Difficulty | Evidence |
|---:|---|---|---|---|---|
| 1 | Fix high-severity security findings (logout `jwt.decode`, VdoCipher authz, plaintext password in activation token, course IDOR, Khalti pidx binding) | Security | **Critical** | Medium | `security-audit.md` H1–H6 |
| 2 | Redis-backed distributed rate limiting + Cloudflare edge rules + verified proxy IP | Security/Scale | **Critical** | Medium | `rate-limit-audit.md`; 429s measured at 10/1000 per worker |
| 3 | Add explicit Mongoose pool settings/timeouts and `autoIndex:false`; build indexes via migration | Database | **High** | Low | `utils/db.ts:8`; 5 pools on inspected host |
| 4 | Add the compound indexes from `performance-audit.md §4` (validate with `explain()`) | Database | **High** | Low | Missing indexes on payments, attempts, quizzes, notifications, etc. |
| 5 | Paginate + project unbounded list endpoints (users, courses, quizzes, payments, notifications, chat, meetings, analytics) | API/DB | **High** | Medium | `user.service.ts:49`, `course.service.ts:255-262`, `payment.controller.ts:687-709`, etc. |
| 6 | Optimize dashboard: limit quiz fields, cache leaderboard more aggressively, batch/parallelize, add per-user cache | API | **High** | Medium | `dashboard.controller.ts:21-54`; P95 848 ms @100 VUs |
| 7 | Benchmark/tune bcrypt cost or move to Argon2id; consider auth rate-limit + proof-of-work/captcha on login | Auth/CPU | **High** | Medium | Login ceiling ~32 RPS |
| 8 | Move notifications, Expo pushes, emails, mirror rebuilds, quiz import to BullMQ queue with bounded concurrency | Background | **High** | Medium | Inline fan-out in `chat.controller.ts:267-283`, `liveclass.service.ts:97-119` |
| 9 | Add transactions/idempotency to payment approval, order creation, account deletion, subject cascades | Correctness | **High** | Medium–High | No `startSession` anywhere |
| 10 | Add CDN + short-TTL cache for public course/quiz projections; normalize cache TTL/invalidation | Caching | Medium–High | Medium | 7-day/no-TTL cache writes |
| 11 | Add security headers (helmet/CSP/HSTS), CSRF, safe error messages, role enum | Security | Medium–High | Low–Medium | `security-audit.md` M3–M5 |
| 12 | Set Docker CPU/memory limits, healthchecks, explicit worker count, non-root images | Infra | Medium | Low | Compose has no limits |
| 13 | Add APM, MongoDB slow-query profiler, Redis metrics, P95/P99 alerts, backup/PITR + restore drills | Observability | Medium | Medium | No monitoring/backup config found |
| 14 | Frontend bundle splitting, image optimization (Next/Image, AVIF/WebP), prefetch critical API calls | Frontend | Medium | Medium | Next.js 13 client, no CDN config |
| 15 | WebSocket gateway fleet + per-socket rate limits; load-test 5,000 sockets | Real-time | Low now / High at scale | Medium | 1,000 sockets already pass |

---

## 2. Detailed actions by area

### API optimization
- Add per-route limiters per `rate-limit-audit.md` (login 5/15 min per IP+email + account lockout; payment/upload 10/hour; public GET 120–300/min).
- Return DTOs instead of full Mongoose documents; `addQuestion`/`addAnswer` currently return the entire course (`course.controller.ts:904-907,993-996`).
- Add `page`/`limit`/cursor params with hard caps (e.g., 50–100) to all list endpoints.
- Replace 12 sequential `countDocuments()` in `utils/analytics.generator.ts:15-39` with one `$facet` aggregation or precomputed daily counters.
- Change logout to `POST`; implement refresh-token rotation with `jti` reuse detection.
- Align `express.json({limit:"150mb"})` with actual needs; most JSON endpoints need <1 MB, keep large limit only on upload routes.

### Database optimization
- Apply indexes in rolling fashion with `explain("executionStats")` validation; avoid building indexes in every cluster worker (`autoIndex:false`).
- Rewrite regex searches using normalized lowercase fields (`emailNormalized`) or text indexes.
- Use `$project` on quiz lists so `questions` arrays are not loaded for catalog views.
- Replace per-subject permission DB reads with one `assignedSubjectIds` lookup + `Set` (`middleware/permissions.ts:21-40`, `subject.controller.ts:508-516`).
- Replace per-quiz `create` loops with `insertMany` unordered (`quiz.controller.ts:727-757`).
- Use transactions for payment/order/account deletion; keep external calls (mail, Zoom, Expo) outside transactions via an outbox pattern.
- Add a date window to revenue aggregation (`payment.controller.ts:757-769`).

### Redis / caching
- Use a Redis-backed store for `express-rate-limit` (e.g., `rate-limit-redis`) with Lua-script atomicity.
- Set `maxmemory` and an eviction policy appropriate to key roles; consider separate Redis instances for sessions (persistent) and cache (evictable).
- Give **every** cache write a TTL; `course.controller.ts:342` currently writes without TTL.
- Invalidate user cache on role update (`services/user.service.ts:58-64`) and on password change.
- Cache only public projections; avoid caching full course docs with paid fields.
- Monitor Redis `used_memory`, evicted_keys, hit rate, and pub/sub lag.

### CDN / static / images
- Put Next.js static assets and uploaded media behind a CDN with long immutable caching for hashed assets.
- Use Next.js Image Optimization with WebP/AVIF; resize thumbnails server-side.
- Set `Cache-Control` on `/get-courses`, `/get-quizzes`, `/plans`, `/about`, `/get-layout/:type` with short TTL + stale-while-revalidate.
- Offload 2 GB uploads to signed direct-to-object-storage URLs instead of streaming through Node.

### Frontend
- Route-level code splitting and prefetch for dashboard/quiz pages; avoid fetching the full quiz payload before attempt start.
- Use React Query/SWR-style stale-while-revalidate for read-heavy views; avoid duplicate concurrent requests.
- Ensure clients call `/refreshtoken` before the 5-minute access token expires (this caused 401s in long tests).
- Add CSP-compatible asset loading; keep tokens out of web storage.

### Connection pooling / horizontal scaling / load balancing
- Cap pools explicitly; target `maxPoolSize × workers × nodes` below the MongoDB connection limit (e.g., 10 × 4 × 4 = 160 for 4 nodes).
- Run multiple app instances behind Nginx/Cloudflare/ALB; healthcheck `GET /` (but rate-limit it at edge).
- Keep Socket.IO sticky-free via the existing Redis pub/sub (`socketServer.ts:18-21,97-109`); consider a dedicated WS fleet at 5k+ sockets.
- Set `WEB_CONCURRENCY` explicitly instead of `os.cpus().length` on large hosts.

### Background queues
- Introduce BullMQ (Redis) jobs: `notification.push`, `email.send`, `media.rebuild`, `quiz.import`, `subscription.expire`.
- Use idempotent job keys and bounded concurrency; move the per-minute live-class cron to enqueue jobs rather than process inline.
- Add dead-letter handling and retry/backoff.

### Auto-restart / monitoring / error handling
- Docker `restart: unless-stopped` exists; add healthchecks and resource limits.
- Modern `uncaughtException`/`unhandledRejection` handlers should log and exit so the orchestrator restarts (currently they only log, `server.ts:10-19`).
- Add OpenTelemetry traces for HTTP → DB → Redis → external API; dashboards for P50/P95/P99, RPS, 429/4xx/5xx, CPU, RSS, pool utilization, queue depth.
- Alert thresholds derived from measurements: P95 > 1 s, error rate > 1%, node CPU > 70% sustained, Mongo CPU > 60% sustained.
- Centralize error responses: generic client messages + request ID; detailed logs server-side only.

---

## 3. Staged rollout

**Phase 0 — immediately (security/blockers):** items 1, 2, 11. Re-run security tests in staging.  
**Phase 1 — quick wins (days):** items 3, 4, 12, cache TTL fixes; expected P95 improvement at 100–250 VUs `[Estimated]`.  
**Phase 2 — core scaling (1–2 weeks):** items 5, 6, 7, 8, 9; re-run `k6-mixed.js` and `k6-crash-ramp.js` against staging with an isolated load generator.  
**Phase 3 — scale-out (weeks):** items 10, 13, 14, 15; multi-node load test at 1,000+ VUs with edge rate limits and CDN.  
**Phase 4 — 5k/10k:** capacity plan in `performance-audit.md §Direct answer`; validate each tier with staged load tests before promotion.

---

## 4. Verification checklist after each phase

1. Re-run `bash run-load-tests.sh full` with an **isolated** load generator.
2. Re-run `bash run-load-tests.sh ramp` and `bash run-load-tests.sh ws`.
3. Confirm P95 at 100 VUs < 500 ms and at 250 VUs < 1.5 s (targets `[Estimated]`).
4. Confirm zero 5xx and 429 behavior matches configured edge+app limits.
5. Confirm MongoDB `explain()` shows index usage on the hot queries.
6. Confirm no cache writes without TTL and no secrets in logs/images.
