# Load Balancing & Request-Limits Audit — Super100

**Audit date:** 2026-12-09
**Scope:** `backend/` (Express API, Socket.IO, Redis, cluster mode),
`docker-compose.yml`, `.github/workflows/`, deployment topology, and all
`/api/v1` rate/body/upload limits. Client (`client/`, `super100/`) reviewed only
where it affects balancing (socket transport, API fan-out).
**Method:** source inspection. No production endpoint was probed and no
configuration was changed. Evidence labels:

- **[Verified]** read directly from source or repo config in this audit.
- **[Measured]** taken from the earlier isolated load tests in
  `reports/performance-audit/load-test-results.md` (2026-11-30/12-01).
- **[Estimated]** derived from source/shape; not load-tested.
- **[Unknown]** deployment fact not present in the repository.

---

## 1. Executive summary

The application is **not horizontally load-balanced today**. It runs as a
**single Docker service on a single host**, with Node's `cluster` module forking
one worker per CPU inside that one container, and Cloudflare assumed as the only
edge layer (no proxy/LB config is committed). There is **no committed reverse
proxy, upstream pool, second instance, or rolling-deploy strategy**.

What is genuinely in good shape:

- Rate-limit counters are **Redis-backed and shared**, so multiple workers /
  instances already enforce one common limit (**[Verified]**,
  `backend/utils/rateLimit.ts:198-245`).
- Sessions, IP blocks and Socket.IO fan-out already use **shared Redis**
  (sessions, `socketServer.ts:22-30`), so the stateful pieces are mostly
  multi-instance ready.
- Client IP handling is hardened for Cloudflare (`trust proxy = false` + CIDR
  validation, `backend/app.ts:5`, `backend/utils/proxySecurity.ts`).
- Health checks exist for both services in `docker-compose.yml`.

The highest-risk gaps are operational, not architectural:

1. **Single point of failure / no LB** — one host, one compose stack, no replicas.
2. **Unbounded cluster sizing** — `os.cpus().length` workers per container with
   no CPU/memory limits → connection and memory blow-up on large hosts
   (`backend/server.ts:29-33`).
3. **Unauthenticated Socket.IO broadcast** — any anonymous socket can emit
   `notification` and fan it out to every connected client
   (`backend/socketServer.ts:132-135`); no per-socket rate limit.
4. **Per-request write amplification** — traffic analytics does Redis
   `EVAL`s + a Mongo `TrafficLog` insert + `IPReputation` upsert on *every* API
   request (`backend/middleware/trafficCollector.ts`).
5. **No graceful shutdown / crash exit** — SIGTERM is unhandled and
   `uncaughtException`/`unhandledRejection` only log
   (`backend/server.ts:10-19`), so stalled workers stay in rotation.

**Readiness verdict:** single-node is production-usable with the current
Redis-backed rate limiting; **multi-instance / blue-green is not safe yet**
until items 1, 2, 3 and 5 are addressed.

---

## 2. Current topology (as committed)

```
Internet
  │  (Cloudflare assumed — no config in repo)          [Unknown]
  ▼
Host (single self-hosted runner: .github/workflows/deploy.yml)
  │
  ├─ docker service "backend"  -> host :5007 -> container :5000
  │     └─ Node CLI cluster: primary + N workers (N = os.cpus().length)
  │           each worker: Express + Socket.IO + own Mongo pool
  │
  ├─ docker service "client"   -> host :3000 -> container :3000 (next start)
  │
  ├─ MongoDB (external/Atlas or host)                  [Unknown]
  └─ Redis (external/host)  — rate limits, sessions,
                              IP blocks, socket pub/sub, caches
```

Evidence: `docker-compose.yml:1-56` (no `deploy.replicas`, no `mem_limit`,
no `cpus`, both ports published), `backend/server.ts:21-63`,
`.github/workflows/deploy.yml` (single `home-server`, `docker compose up -d`).

**No nginx/HAProxy/Traefik/upstream config exists anywhere in the repo**
(`*.conf`, compose, workflows searched). `reports/performance-audit/CLOUDFLARE_PROXY_SECURITY.md`
itself states the origin topology "cannot be verified from this repository."

---

## 3. Load-balancing findings

### LB-1 — No load balancer / no horizontal redundancy — **High**

- Only one `backend` service, one `client` service, no replicas
  (`docker-compose.yml`). A host, container or port failure takes the API down.
- Deployment is `docker compose up -d` on one self-hosted runner
  (`.github/workflows/deploy.yml`); no second node, no drain, no canary.
- Cloudflare is assumed but its origin (direct `:5007`), proxy mode, and
  firewall are **not in the repo** and therefore unverified.
- **Impact:** zero redundancy; every deploy is a restart window; DDoS protection
  depends entirely on Cloudflare being correctly wired.
- **Fix:** add a real ingress tier (Cloudflare → origin LB or Nginx/HAProxy with
  ≥2 backend containers), pin the origin to Cloudflare IPs/authenticated origin
  pulls, and use `docker compose --scale backend=2` behind the LB only *after*
  LB-3 and LB-7 are fixed.

### LB-2 — Cluster size is unbounded and unconfigured — **High**

- `const numCPUs = os.cpus().length; for (...) cluster.fork();`
  (`backend/server.ts:29-33`) runs **inside a container with no CPU limit**
  (`docker-compose.yml` has no `cpus:`/`mem_limit:`). On a 32/64-vCPU host this
  forks 32/64 Node processes, each with its own Mongo pool and Redis clients.
- No `WEB_CONCURRENCY` override, no `cluster.schedulingPolicy` setting.
- **[Estimated]** with Mongoose's default pool of 100 per worker, 8 workers = up
  to 800 Mongo connections *per container*, before adding instances.
- **Fix:** cap workers explicitly (`WEB_CONCURRENCY`, default 2–4), set container
  `cpus`/`mem_limit`, and set `maxPoolSize` so
  `pool × workers × instances < DB connection budget`.

### LB-3 — Socket.IO long-polling has no sticky sessions — **High (for any non-websocket client)**

- Server does not force transports (`backend/socketServer.ts:72-114`), so the
  Engine.IO default `['polling','websocket']` is accepted.
- Web/mobile clients in this repo pin `transports: ["websocket"]`
  (`client/app/components/...`, `super100/utils/socket.ts`), which is safe
  without stickiness.
- But **any generic/older client using polling** behind >1 worker/instance can
  have its handshake and follow-up request land on different processes →
  `Session ID unknown`. Node cluster's round-robin distribution makes this
  reachable even on a single host.
- **Fix:** set `transports: ["websocket"]` server-side in
  `new SocketIOServer(...)`, or enable sticky sessions at the LB. Redis pub/sub
  already makes websocket fan-out worker-agnostic (`socketServer.ts:22-30`).

### LB-4 — Cron jobs are only primary-safe, not multi-container-safe — **Medium**

- `scheduleJob` runs only when `cluster.isPrimary`
  (`backend/utils/cron.ts`), which correctly prevents per-worker duplication.
- With **multiple containers** (the natural scale-out step) every container's
  primary runs the same jobs → duplicate live-class reminders, notification
  cleanup, etc.
- **Fix:** guard jobs with a Redis lock (`SET key token NX PX`) or move them to a
  single dedicated worker/BullMQ.

### LB-5 — No graceful shutdown / no drain — **Medium**

- No `SIGTERM`/`SIGINT` handler; no `server.close()`, `io.close()`,
  `mongoose.disconnect()`, `redis.quit()` anywhere in `server.ts`/`app.ts`
  (**[Verified]** — grep returned nothing).
- `uncaughtException`/`unhandledRejection` only `console.error` and continue
  (`backend/server.ts:10-19`), so a wedged worker stays healthy-looking.
- **Impact:** restarts and any future rolling deploy drop in-flight requests and
  can leave half-dead workers serving traffic.
- **Fix:** on signal: stop accepting connections, `server.close()`, close
  Socket.IO, drain Redis/Mongo, then exit; change crash handlers to log + exit(1)
  so the supervisor restarts a clean worker.

### LB-6 — Mongo/Redis connection topology not tuned for scale-out — **Medium**

- No `maxPoolSize`, `minPoolSize`, `serverSelectionTimeoutMS`,
  `socketTimeoutMS`, or `autoIndex:false` in `backend/utils/db.ts`
  (**[Verified]**).
- Every worker/instance builds indexes at startup (default `autoIndex:true`);
  on scale-out this multiplies index builds and connection storms.
- **Fix:** explicit pool/timeout settings, `autoIndex:false` in production,
  build indexes via a migration, and size pools per LB-2.

### LB-7 — Redis is a shared hard dependency and a potential bottleneck — **Medium**

- Every API request now does: global limiter Redis op, IP-block `SMEMBERS` +
  `MGET`, plus several traffic-analytics Redis `EVAL`s, then Mongo writes
  (`backend/utils/rateLimit.ts`, `backend/middleware/ipBlockEnforcement.ts`,
  `backend/middleware/trafficCollector.ts`).
- Limiter is **fail-closed**: Redis error → HTTP `503`
  (`backend/utils/rateLimit.ts:233-241`), and `ioredis` is configured with
  `maxRetriesPerRequest:1`, `commandTimeout:5000` (`backend/utils/redis.ts`).
- Redis is a single logical service in the committed config (no Sentinel/Cluster
  in repo). Redis saturation or a failover blip becomes API-wide `503`s.
- **Fix:** run Redis with HA/replica + persistence appropriate to sessions,
  separate "session/limiter" from "cache/analytics" if load grows, and alert on
  limiter `503`s. Cache the IP-block prefix set in memory with pub/sub
  invalidation to remove 2 Redis round-trips/request.

### LB-8 — HTTP timeouts are tuned for huge uploads but not for a proxy — **Medium**

- `server.requestTimeout = 24h` (`backend/server.ts:48`); `keepAliveTimeout` /
  `headersTimeout` are left at Node defaults (~5s / ~60s).
- Node's 5s default `keepAliveTimeout` is shorter than typical Cloudflare idle
  reuse and is a known source of sporadic `502`s behind a proxy.
- 24h request timeout + no `maxConnections` favours slowloris / slot exhaustion.
- **Impact:** intermittent 502s behind Cloudflare; upload routes can hold sockets
  for a day.
- **Fix:** `keepAliveTimeout ≈ 65s`, `headersTimeout > keepAliveTimeout`,
  `requestTimeout` scoped to upload/stream routes only, and a sensible global
  timeout.

### LB-9 — Client tier is single-process, non-standalone — **Medium**

- `client/Dockerfile` uses `next start` (one process), no
  `output: "standalone"` in `next.config.js`, no replicas.
- Static assets/image optimizer run in the Next process; no CDN cache policy for
  Next assets is committed.
- **Fix:** `output: "standalone"`, run ≥2 replicas behind the LB, and put static
  assets + `/_next/static` + media behind Cloudflare/CDN with immutable caching.

### LB-10 — Large uploads assume direct-to-storage, but the legacy route streams through Node — **Medium**

- `course.route.ts` keeps a 10 GB multer **disk** upload
  (`MAX_VIDEO_BYTES = 10 * 1024 * 1024 * 1024`,
  `backend/routes/course.route.ts:2-49`); `subject.route.ts` also allows 10 GB.
- Multipart "initiate" routes exist (`/upload-course-video/multipart/initiate`,
  `initiateCourseMaterialUpload`) which is the correct scale path.
- Cloudflare's proxied request-body limit (100 MB on non-Enterprise plans;
  ~500 MB Enterprise) **[Estimated]** will reject multi-GB uploads that go
  through the proxy, regardless of the Node limit.
- **Fix:** make presigned/direct-to-R2 the only path for large media; keep the
  streaming route behind a non-proxied origin host or remove it.

### LB-11 — Health/readiness is good but not LB-wired — **Low**

- `GET /health/ready` checks Mongo (`readyState`) and `redis.ping()`
  (`backend/app.ts:96-109`); compose health checks use it
  (`docker-compose.yml:16-25`).
- But there is no LB upstream config consuming this, and no separate liveness
  endpoint. **[Estimated]** once an LB is added it can reuse `/health/ready`.
- **Fix:** point the LB health check at `/health/ready`, add a trivial
  `/health/live`, and set `start_period`/drain to match rolling deploys.

### LB-12 — DB write amplification from per-request analytics — **Medium**

- `trafficCollector` runs on every `/api/v1` request: `TrafficLog.create(...)`
  plus `IPReputation.findOneAndUpdate(...)` and several Redis counter `EVAL`s,
  inside `setImmediate` (`backend/middleware/trafficCollector.ts`).
- It doesn't block the response, but at high RPS it becomes a Mongo *write*
  bottleneck and a Redis op amplifier, independent of business logic.
- **[Measured]** MongoDB CPU already reached ~64% under 250 mixed VUs with only
  light analytics volume.
- **Fix:** sample (e.g., 10–25% of 2xx GETs), batch inserts, or push to a queue;
  always retain 4xx/5xx and auth events.

---

## 4. Request-limit findings

### RL-1 — Rate limiting is Redis-backed and distributed — **Good**

`backend/utils/rateLimit.ts` defines all limiters via `express-rate-limit` with
`rate-limit-redis`, `standardHeaders: "draft-6"`, `legacyHeaders:false`, an
HMAC-hashed identifier key, and a `429` + `Retry-After` + `RATE_LIMITED` body.
Shared store means counters are common across workers/instances
(`rateLimit.ts:198-245`). Automated coverage exists in
`backend/tests/rateLimit.test.ts` (shared counters, TTL expiry, hashed email key,
spoofed-header resistance, fail-closed 503).

### RL-2 — Default limits

| Limiter | Default | Window | Key |
|---|---|---|---|
| Global (`/api/v1`) | 1,000 | 15 min | verified IP |
| Login | 10 | 15 min | user/email/IP |
| Registration | 5 | 60 min | user/email/IP |
| OTP | 5 | 15 min | user/token/IP |
| Password reset | 5 | 60 min | user/token/IP |
| Refresh | 30 | 15 min | user/IP |
| Video OTP/resolve | 10 | 1 min | user/IP |
| Payment initiation | 10 | 15 min | user |
| Payment verification | 20 | 15 min | user |
| Upload | 10 | 15 min | user/IP |
| Quiz submit/start | 30 | 15 min | user |
| Chat write | 60 | 1 min | user |
| Admin sensitive | 30 | 1 min | admin user |

Source: `backend/utils/rateLimit.ts:33-119`, documented in
`reports/performance-audit/RATE_LIMIT_CONFIGURATION.md` and `.env.example`.

### RL-3 — Global limiter does **not** cover app-level/unprefixed routes — **Medium**

- Mounted as `app.use("/api/v1", globalLimiter)` (`backend/app.ts:85`), so:
  - `GET /` (root status, `app.ts:111`) — **unlimited**
  - `GET /test` (`app.ts:144`) — **unlimited** (only reachable outside `/api/v1`)
  - `GET /health/ready` (`app.ts:96`) — **unlimited** (intended)
- `express.json({ limit: "150mb" })` (`app.ts:90`) is global, so `/test` can be
  sent a 150 MB body with no limiter.
- **Fix:** delete `/test` in production; mount a small IP limiter on `/` and any
  remaining non-`/api/v1` route, or move everything under the limited tree.

### RL-4 — 150 MB JSON body limit is very large for a global parser — **Medium**

- `express.json({ limit: "150mb" })` applies to every route, including tiny auth
  and read endpoints (`backend/app.ts:90`).
- Intended for base64 course slides/notes, but it also raises the cost of a
  single unauthenticated POST and memory pressure per worker.
- **Fix:** keep a small default (e.g., 1 MB) and mount the large parser only on
  the specific material/base64 routes; move large media to multipart/streaming.

### RL-5 — Upload sizes and proxy mismatch — **Medium**

- Course video 10 GB, subject upload 10 GB, quiz import 10 MB, quiz image 5 MB
  (`backend/routes/course.route.ts:44-49`, `subject.route.ts:53`,
  `quiz.route.ts:23,70`).
- With upload limiters at 10/15 min, rate is bounded, but **size** is not bounded
  by storage quota and the 10 GB route streams through Node.
- Large uploads exceed Cloudflare proxy body limits (see LB-10).
- **Fix:** presigned direct-to-R2 for large files, per-user storage quota,
  enforce MIME + size at the edge, and keep JSON bodies small.

### RL-6 — Socket.IO has no event-level rate limit and broadcasts anonymously — **High**

- `socket.on("notification", data => emitToRooms([], "newNotification", data))`
  (`backend/socketServer.ts:132-135`).
- Anonymous sockets are explicitly allowed (`socketServer.ts:115-123`), so **any**
  connected client (or script) can spam `notification`, which the server then
  publishes via Redis and broadcasts to **all** clients on **all** workers.
- Payload is capped only by Engine.IO's default `maxHttpBufferSize` (1 MB);
  there is no per-socket event throttle.
- **Impact:** trivial client-side DoS / broadcast spam; amplified across the
  cluster through Redis pub/sub.
- **Fix:** require `socket.data.userId` for `notification`; rate-limit socket
  events per connection (token bucket); validate event names/payload schema;
  consider sending admin notifications server-side only.

### RL-7 — Traffic/security thresholds exist but are post-hoc only — **Low/Medium**

- `TRAFFIC_SUSPICIOUS_REQUEST_THRESHOLD=300`, `TRAFFIC_FAILED_LOGIN_THRESHOLD=10`,
  `TRAFFIC_SECURITY_RESPONSE_THRESHOLD=30` per 15 min
  (`backend/.env.example`, `backend/middleware/trafficCollector.ts`).
- These raise security events / risk score but do **not** themselves block; the
  actual blocking is the rate limiter and IP-block middleware. Ensure the admin
  IP-block console is actually used.

### RL-8 — Verify client IP behind the real ingress — **Low (config-dependent)**

- `trust proxy = false` + Cloudflare CIDR validation is correct
  (`backend/app.ts:5`, `backend/utils/proxySecurity.ts`).
- It only works if requests actually arrive **from** a Cloudflare range. If a
  non-Cloudflare LB is added, it must be listed in `TRUSTED_PROXY_CIDRS` with a
  maintained `X-Forwarded-For`, otherwise all clients collapse to the LB IP and
  share one rate-limit bucket.
- **Fix:** when the LB is added, set `TRUSTED_PROXY_CIDRS` to its ranges and
  verify per-visitor keys in Redis.

### RL-9 — Rate-limit thresholds vs. legit UI bursts — **Low**

- Global = 1,000 / 15 min **per user** (~66/min). Admin-sensitive = 30/min.
- Dashboards/analytics can issue many parallel calls; if admin pages fan out
  >30 requests/min the admin limiter can block normal work.
- **Fix:** after metrics exist, tune `RATE_LIMIT_*` per real traffic; consider a
  separate higher read limit for trusted admins or burst allowance.

### RL-10 — No HTTP connection/concurrency cap — **Low/Medium**

- No `server.maxConnections`, no per-IP concurrency cap, no queue/backpressure.
- Combined with LB-8, a single client can open many sockets.
- **Fix:** set `server.maxConnections`, rely on Cloudflare/edge connection
  limits, and add per-IP connection caps at the LB.

---

## 5. Risk register

| ID | Finding | Severity | Category | Fix effort |
|---|---|---|---|---|
| LB-1 | No LB / single instance / SPOF | High | Availability | Medium |
| LB-2 | Unbounded cluster size, no CPU limits | High | Capacity | Low |
| LB-3 | Socket.IO polling without sticky sessions | High* | Real-time | Low |
| RL-6 | Anonymous unthrottled socket broadcast | High | Abuse / DoS | Low |
| LB-5 | No graceful shutdown / crash-exit | Medium | Reliability | Low |
| LB-6 | Mongo pool/index not tuned | Medium | Scale | Low |
| LB-7 | Redis SPOF + per-request op amplification | Medium | Capacity | Medium |
| LB-8 | Proxy-incompatible HTTP timeouts | Medium | Reliability | Low |
| LB-9 | Single-process Next client | Medium | Scale | Low |
| LB-10 | Large uploads through Node vs proxy cap | Medium | Capacity | Medium |
| LB-12 | Per-request analytics write amplification | Medium | Capacity | Medium |
| LB-4 | Cron duplication on multi-container | Medium | Correctness | Low |
| RL-3 | `/test`, `/` exempt from global limit | Medium | Abuse | Low |
| RL-4 | 150 MB global JSON limit | Medium | Abuse | Low |
| RL-5 | Upload size/quota unbounded | Medium | Cost/Abuse | Medium |
| LB-11 | Health check not wired to LB | Low | Ops | Low |
| RL-8 | Proxy CIDR must match real ingress | Low* | Rate-limit | Config |
| RL-9 | Admin/global limits may throttle UI | Low | UX | Tune |
| RL-10 | No connection cap | Low/Medium | Abuse | Low |

\* High only if a non-websocket client or a non-Cloudflare proxy is introduced.

---

## 6. Prioritized remediation plan

### P0 — before any multi-instance / rolling deploy

1. **Cap workers + container resources.** Add `WEB_CONCURRENCY` (2–4) and
   `cpus`/`mem_limit` to the backend service; stop using raw
   `os.cpus().length`. Set `maxPoolSize` accordingly. *(LB-2, LB-6)*
2. **Lock down sockets.** Require authenticated user for `notification`;
   add per-socket event throttling; set server `transports: ["websocket"]` (or
   enable LB sticky sessions). *(RL-6, LB-3)*
3. **Graceful shutdown + crash exit.** Add SIGTERM/SIGINT drain; make
   `uncaughtException` exit(1) after logging. *(LB-5)*
4. **Add a real ingress/LB** in front of ≥2 backend replicas, origin restricted
   to Cloudflare/authenticated pulls. *(LB-1)*

### P1 — quick hardening

5. Remove `/test` in production and add a small limiter to `/` / non-`/api/v1`
   routes. *(RL-3)*
6. Replace the global 150 MB JSON parser with a 1 MB default + route-scoped
   large parser. *(RL-4)*
7. Set `keepAliveTimeout`/`headersTimeout` for proxy compatibility and scope
   the 24 h timeout to upload/stream paths. *(LB-8)*
8. Make large uploads presigned direct-to-R2 only; add storage quotas.
   *(LB-10, RL-5)*
9. Redis HA + alerting on limiter `503`s; cache IP-block prefix set.
   *(LB-7)*
10. `autoIndex:false` + migration-built indexes; explicit Mongo timeouts.
    *(LB-6)*

### P2 — scale & observability

11. Sample/batch traffic analytics. *(LB-12)*
12. Redis-lock cron jobs for multi-container safety. *(LB-4)*
13. Next `output: "standalone"` + ≥2 replicas + CDN cache for static/media.
    *(LB-9)*
14. Wire LB health checks to `/health/ready`, add `/health/live`, and tune
    rate-limit values from live metrics. *(LB-11, RL-9)*
15. Add `server.maxConnections` and edge connection limits. *(RL-10)*

---

## 7. Verification plan after fixes

1. **Distributed limit test:** run two backend instances against one Redis and
   confirm a shared counter trips at the configured value
   (`backend/tests/rateLimit.test.ts` already covers the primitive).
2. **Socket fan-out:** connect via polling through the LB and confirm no
   `Session ID unknown`; confirm anonymous `notification` emits are rejected.
3. **Graceful deploy:** during `docker compose up -d` / rolling restart, confirm
   zero dropped in-flight requests and sockets reconnect.
4. **Proxy IP:** through the real ingress, confirm Redis limiter keys are
   per-visitor (not all the LB IP); send forged `X-Forwarded-For` /
   `CF-Connecting-IP` from a non-trusted peer and confirm it is ignored.
5. **Timeouts:** verify a long upload vs. a normal request both behave; no
   sporadic `502`s from Cloudflare after `keepAliveTimeout` tuning.
6. **Load:** rerun the isolated `k6` mixed workload at 100/250 VUs and confirm
   Redis limiter latency and Mongo write load stay bounded with sampling on.

---

## 8. Evidence index

| Area | Files |
|---|---|
| Rate limits / Redis store | `backend/utils/rateLimit.ts`, `backend/tests/rateLimit.test.ts` |
| Client IP / proxy trust | `backend/app.ts:5`, `backend/utils/proxySecurity.ts` |
| Cluster / server / timeouts | `backend/server.ts:10-63` |
| Cron primary guard | `backend/utils/cron.ts` |
| Socket.IO | `backend/socketServer.ts` |
| Traffic analytics | `backend/middleware/trafficCollector.ts` |
| IP blocks | `backend/utils/ipBlock.ts`, `backend/middleware/ipBlockEnforcement.ts` |
| Redis / Mongo client | `backend/utils/redis.ts`, `backend/utils/db.ts` |
| Body/upload limits | `backend/app.ts:90`, `backend/routes/course.route.ts`, `subject.route.ts`, `quiz.route.ts` |
| Compose/deploy | `docker-compose.yml`, `.github/workflows/deploy.yml` |
| Prior context | `reports/performance-audit/rate-limit-audit.md` (older, superseded on Redis store), `RATE_LIMIT_CONFIGURATION.md`, `CLOUDFLARE_PROXY_SECURITY.md`, `load-test-results.md`, `optimization-roadmap.md` |

> Note: `reports/performance-audit/rate-limit-audit.md` describes an older
> in-memory, per-worker limiter. The current code uses a **Redis-backed
> distributed store**; this report reflects the current source.
