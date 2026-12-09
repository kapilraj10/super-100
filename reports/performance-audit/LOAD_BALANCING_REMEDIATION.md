# Load Balancing & Request-Limits Remediation — Super100

- **Date:** 2026-12-09
- **Source audit:** `docs/LOAD_BALANCING_LIMITS_AUDIT.md`
- **Scope:** backend cluster/runtime, MongoDB/Redis usage, Socket.IO, traffic analytics, R2 multipart cleanup, cron safety, Next.js build/runtime, docker-compose limits, env documentation.
- **Safety:** no production data, MongoDB, Redis, R2 objects, `.env` files, DNS, Cloudflare, or deployments were changed. No secrets were printed or committed. No commit was created.

## 1. Result summary

| ID | Finding | Status | Where |
| --- | --- | --- | --- |
| LB-1 | No ingress tier / single origin | **Infra pending** (documented) | §9, §10 |
| LB-2 | Unbounded cluster size, no CPU limits | **Fixed (code + compose)** | `server.ts`, `docker-compose.yml` |
| LB-3 | Socket.IO long-polling without sticky sessions | **Fixed** | `socketServer.ts` |
| LB-4 | Cron jobs not multi-container safe | **Fixed** | `utils/cron.ts` |
| LB-5 | No graceful shutdown / drain | **Fixed** | `server.ts`, `utils/lifecycle.ts` |
| LB-6 | Mongo/Redis topology not tuned | **Fixed (config), Redis HA pending** | `utils/db.ts`, `utils/redis.ts` |
| LB-7 | Redis is a shared hard dependency | **Partially mitigated / infra pending** | `utils/redis.ts` |
| LB-8 | Proxy-incompatible HTTP timeouts | **Fixed** | `server.ts` |
| LB-9 | Next client single-process / non-standalone | **Fixed (code), replicas pending** | `client/next.config.js`, `client/Dockerfile` |
| LB-10 | Legacy large upload path through Node | **Mitigated; proxy/quota pending** | `services/r2Storage.service.ts`, `utils/r2Cleanup.ts` |
| LB-11 | Health probes not LB-wired | **Fixed (endpoints), LB wiring pending** | `app.ts`, `docker-compose.yml` |
| LB-12 | Analytics write amplification | **Fixed** | `middleware/trafficCollector.ts` |
| RL-1 | Redis-backed distributed rate limiting | **Preserved** | no change |
| RL-2 | Default rate limits | **Preserved** | no change |
| RL-3 | `/` and `/test` not globally limited | **Fixed** | `app.ts` |
| RL-4 | 150 MB global JSON parser | **Fixed** | `app.ts` |
| RL-5 | Upload size/quota mismatch | **Documented; presigned path already present** | §9 |
| RL-6 | Anonymous, unthrottled socket broadcast | **Fixed** | `socketServer.ts`, `tests/socketSecurity.test.ts` |
| RL-7 | Post-hoc-only traffic thresholds | **Accepted (by design), sampling added** | `trafficCollector.ts` |
| RL-8 | Trusted proxy CIDRs must match ingress | **Config pending when LB is added** | §9 |
| RL-9 | Rate limits vs. UI bursts | **Tune from live metrics later** | §9 |
| RL-10 | No HTTP connection cap | **Fixed** | `server.ts` |

## 2. Backend cluster, limits, and shutdown (LB-2, LB-5, LB-8, RL-10)

`backend/server.ts` now:

- Resolves workers via `WEB_CONCURRENCY` (validated 1–64). Default is `min(2, os.availableParallelism())` instead of one worker per host core.
- Respawns dead workers with exponential backoff `1s → 30s`, resetting after a worker stays alive for 60 s; no respawn while shutting down.
- Handles `SIGTERM` / `SIGINT`: marks the process unready, stops accepting connections, closes idle sockets, closes Socket.IO, disconnects Mongo/Redis, and force-exits after `SHUTDOWN_TIMEOUT_MS` (default 30 s). The primary signals workers and kills stragglers.
- Handles `uncaughtException` / `unhandledRejection` by logging and exiting non-zero (worker) or shutting the primary down, instead of continuing in an unknown state.
- Sets proxy-aware timeouts:

  | Env | Default | Notes |
  | --- | --- | --- |
  | `HTTP_REQUEST_TIMEOUT_MS` | `3600000` | 1 h; media is served by signed redirects, not long Node streams |
  | `HTTP_KEEP_ALIVE_TIMEOUT_MS` | `65000` | above Cloudflare's idle timeout |
  | `HTTP_HEADERS_TIMEOUT_MS` | `max(66000, keepAlive+1000)` | must exceed keep-alive |
  | `MAX_CONNECTIONS` | `0` | 0 disables; edge/container should cap |
  | `SHUTDOWN_TIMEOUT_MS` | `30000` | forced exit bound |
  | `WEB_CONCURRENCY` | `min(2, availableParallelism)` | capped at 64 |

`backend/utils/lifecycle.ts` exposes `beginShutdown()`, `isShuttingDown()`, and `isReady()`. Readiness now returns 503 as soon as draining starts.

Why 1 h is safe: `controllers/media.controller.ts` redirects to signed R2/Drive URLs; the Node process does not stream large media for the normal path. The legacy disk-temp upload routes should use the presigned path; if a genuinely slow legacy upload needs more than 1 h, raise `HTTP_REQUEST_TIMEOUT_MS` deliberately (bounded at 24 h) or retire the legacy route.

## 3. Docker Compose capacity (LB-2)

`docker-compose.yml` now sets:

- `WEB_CONCURRENCY=${WEB_CONCURRENCY:-2}`
- backend `stop_grace_period: 40s` (above the 30 s app shutdown bound)
- backend `deploy.resources.limits.cpus` / `memory` and a memory reservation
- client CPU/memory limits and `stop_grace_period: 30s`

Compose tunables (set in the shell or a root `.env`, not in `backend/.env`):

```dotenv
BACKEND_CPUS=2.0
BACKEND_MEMORY=1g
BACKEND_MEMORY_RESERVATION=256m
CLIENT_CPUS=1.0
CLIENT_MEMORY=512m
```

Validated with `docker compose config --quiet` (passed).

## 4. Socket.IO security and transport (LB-3, RL-6)

`backend/socketServer.ts` now:

- Forces `transports: ["websocket"]`, so no Engine.IO polling is used and sticky sessions are not required. All in-repo clients already force WebSocket.
- Caps socket payloads with `SOCKET_MAX_BUFFER_BYTES` (default 256 KB), `pingTimeout=20s`, `pingInterval=25s`.
- Requires an authenticated socket (`socket.data.userId`) for client-raised notifications.
- Validates notification payloads (non-empty `title`/`message`, bounded lengths).
- Ignores the client-supplied `userId`; uses the authenticated socket identity.
- Delivers student/user alerts only to `ADMINS_ROOM` (previously broadcast to every connected socket). This preserves the existing student → admin dashboard flow in `CourseContentMedia.tsx` → `DashboardHeader.tsx`.
- Throttles `notification` per socket (`SOCKET_NOTIFICATION_MAX` per `SOCKET_NOTIFICATION_WINDOW_MS`, default 10/min).
- Adds `adminNotification`, restricted to `role === "admin"`, for privileged server-side/broadcast use (`SOCKET_ADMIN_NOTIFICATION_MAX`, default 30/min).
- Clears per-socket throttle state on disconnect.

New tests in `backend/tests/socketSecurity.test.ts` cover anonymous rejection, invalid payloads, admin-only restriction, userId spoofing, throttle behavior, and payload bounds.

## 5. MongoDB and Redis (LB-6, LB-7)

`backend/utils/db.ts`:

- Explicit pool: `MONGO_MAX_POOL_SIZE` (30), `MONGO_MIN_POOL_SIZE` (2).
- Timeouts: `MONGO_SERVER_SELECTION_TIMEOUT_MS` (10 s), `MONGO_SOCKET_TIMEOUT_MS` (45 s), `MONGO_CONNECT_TIMEOUT_MS` (10 s), retry `MONGO_CONNECT_RETRY_MS` (5 s).
- `MONGO_AUTO_INDEX` defaults to `true` (safe until a production index migration is confirmed). Set `false` only after indexes are built out-of-band, to avoid duplicate index builds across workers/instances.
- Pool budget: `maxPoolSize × workers × instances` must stay under the MongoDB connection limit.

`backend/utils/redis.ts`:

- Bounded connect/command timeouts and `maxRetriesPerRequest` (default 1) so security limiters fail closed rather than queueing behind a dead Redis.
- Throttled error logging and reconnect/end logs (does not print URLs or secrets).
- Existing HMAC keying, `429` responses, `Retry-After`, and fail-closed `503` behavior are unchanged.

Redis HA/replication and persistence remain infrastructure work and are not implemented in this repository.

## 6. Traffic analytics write amplification (LB-12, RL-7)

`backend/middleware/trafficCollector.ts`:

- Samples successful reads only: `TRAFFIC_GET_SAMPLE_RATE` (default `0.25` in production, `1` outside production).
- Always records writes, auth-sensitive requests, 4xx/5xx responses, and blocked-IP requests.
- Uses a bounded in-process queue (`TRAFFIC_ANALYTICS_QUEUE_MAX`, default 1000) with limited concurrency (`TRAFFIC_ANALYTICS_CONCURRENCY`, default 4).
- Drops with a throttled error log when saturated instead of unbounded async work.
- The queue stores primitive snapshots, not `req`/`res` objects, so it cannot retain request buffers while waiting.
- Existing privacy normalization and post-hoc security signals are preserved.

## 7. Cron and R2 cleanup (LB-4, LB-10)

`backend/utils/cron.ts`:

- Jobs run only in the cluster primary (existing behavior) **and** must acquire a Redis `SET NX PX` lock, so multiple containers/instances do not duplicate reminders/refunds.
- Lock release is token-compared (`GET`/`DEL` via Lua) and TTL-backed (`CRON_LOCK_TTL_MS`, default 30 min). Set the TTL above the longest job.
- If Redis is unavailable, a job run is skipped and logged rather than duplicated.

`backend/services/r2Storage.service.ts` + `backend/utils/r2Cleanup.ts`:

- Added `listR2MultipartUploads()` (paginated `ListMultipartUploads`).
- A Redis-locked cleanup aborts multipart uploads older than `R2_MULTIPART_MAX_AGE_MS` (24 h), every `R2_CLEANUP_INTERVAL_MS` (6 h).
- It only aborts incomplete multipart sessions; it never deletes completed objects.
- Safe with multiple instances via the shared lock (`R2_CLEANUP_LOCK_TTL_MS`).

The existing presigned/direct-to-R2 upload paths remain unchanged. Legacy disk-temp upload routes (`upload-course-video`, subject media) were not removed to preserve compatibility; large bodies should go through the presigned paths and an edge with a matching body limit.

## 8. JSON body limits and public endpoints (RL-3, RL-4)

`backend/app.ts`:

- Default JSON limit is `JSON_BODY_LIMIT` (default `1mb`).
- Image/screenshot/chat paths get `MEDIA_JSON_BODY_LIMIT` (default `15mb`): avatar, layout, about/team images, popup, CEE ranker, payment QR/proof, and chat messages.
- Course slides/notes and subject PDF paths get `LARGE_JSON_BODY_LIMIT` (default `150mb`): course create/edit, subjects/chapters/contents, and routine PDFs.
- `csrfProtection` still runs after parsing; existing CSRF tests pass.
- `GET /` is now rate-limited with the global limiter.
- `GET /test` is registered only when `NODE_ENV !== "production"` and is rate-limited.
- Added `GET /health/live` (503 while draining) and made `GET /health/ready` return 503 while draining or when Mongo/Redis are unavailable.
- `backend/middleware/error.ts` maps parser `entity.too.large` to `413` and `entity.parse.failed` to `400` instead of `500`.

## 9. Next.js and remaining infrastructure items (LB-1, LB-9, RL-5, RL-8, RL-9)

Client:

- `client/next.config.js` now uses `output: "standalone"`.
- `client/Dockerfile` runner stage copies `public`, `.next/standalone`, `.next/static`, and `next.config.js`, then runs `node server.js`. This removes the full `node_modules` copy from the runtime image.
- A pre-existing TypeScript narrowing error in `VideoPlayer.tsx` blocked `next build`; it was fixed by capturing `refreshRequest` after the guard. No behavior change.

Still infrastructure/config work:

- **LB-1:** add Cloudflare → origin ingress or Nginx/HAProxy in front of ≥2 backend replicas; terminate TLS and forward the real client IP. DNS/Cloudflare changes must be done by an operator. The current compose file uses a fixed `container_name` and host port, so those must be removed (and the ingress pointed at the Compose network) before running multiple backend replicas.
- **LB-9 replicas:** run ≥2 client replicas once an ingress exists; serve `.next/static` from the CDN/edge if possible.
- **RL-5:** add a per-user storage quota and enforce an edge request-body limit for the legacy Node upload routes, or retire them in favor of presigned multipart.
- **RL-8:** when the ingress is added, set `TRUSTED_PROXY_CIDRS` to its ranges. Cloudflare ranges are already built in.
- **RL-9:** tune `RATE_LIMIT_*` values from live metrics; no defaults were changed.
- **LB-7:** run Redis with replication/persistence appropriate to sessions, limits, and locks.

Load-balancer health wiring:

- Backend liveness: `GET /health/live`
- Backend readiness: `GET /health/ready`
- Client: `GET /`
- Drain order for rolling deploys: mark unready → wait ≥ probe interval → send `SIGTERM` → wait `stop_grace_period` (40 s).

## 10. Configuration added (`backend/.env.example`)

All new variables are documented with safe defaults in `backend/.env.example`:

`WEB_CONCURRENCY`, `SHUTDOWN_TIMEOUT_MS`, `HTTP_REQUEST_TIMEOUT_MS`, `HTTP_KEEP_ALIVE_TIMEOUT_MS`, `HTTP_HEADERS_TIMEOUT_MS`, `MAX_CONNECTIONS`, `JSON_BODY_LIMIT`, `MEDIA_JSON_BODY_LIMIT`, `MEDIA_JSON_BODY_PATHS`, `LARGE_JSON_BODY_LIMIT`, `LARGE_JSON_BODY_PATHS`, `MONGO_MAX_POOL_SIZE`, `MONGO_MIN_POOL_SIZE`, `MONGO_SERVER_SELECTION_TIMEOUT_MS`, `MONGO_SOCKET_TIMEOUT_MS`, `MONGO_CONNECT_TIMEOUT_MS`, `MONGO_CONNECT_RETRY_MS`, `MONGO_AUTO_INDEX`, `REDIS_CONNECT_TIMEOUT_MS`, `REDIS_COMMAND_TIMEOUT_MS`, `REDIS_MAX_RETRIES_PER_REQUEST`, `SOCKET_MAX_BUFFER_BYTES`, `SOCKET_NOTIFICATION_WINDOW_MS`, `SOCKET_NOTIFICATION_MAX`, `SOCKET_ADMIN_NOTIFICATION_MAX`, `IP_BLOCK_CACHE_TTL_MS`, `IP_BLOCK_CACHE_MAX_ENTRIES`, `TRAFFIC_GET_SAMPLE_RATE`, `TRAFFIC_ANALYTICS_CONCURRENCY`, `TRAFFIC_ANALYTICS_QUEUE_MAX`, `CRON_LOCK_TTL_MS`, `R2_CLEANUP_ENABLED`, `R2_CLEANUP_INTERVAL_MS`, `R2_MULTIPART_MAX_AGE_MS`, `R2_CLEANUP_LOCK_TTL_MS`.

No existing defaults were silently changed except the intentional production traffic sampling default and the bounded cluster default.

## 11. IP-block lookup cache (LB-7 support)

`backend/utils/ipBlock.ts`:

- Adds a short-lived per-IP lookup cache (`IP_BLOCK_CACHE_TTL_MS`, default 3 s; `0` disables).
- Invalidations are published over Redis (`super100:ip-block:v1:invalidate`) and received by each worker; TTL bounds staleness if pub/sub is unavailable.
- Cache is bypassed unless Redis reports `ready`, preserving fail-closed behavior during a Redis outage.
- Cache size is capped (`IP_BLOCK_CACHE_MAX_ENTRIES`, default 10 000).
- Existing block creation/removal and protected-network validation are unchanged.

## 12. Verification performed

| Check | Command | Result |
| --- | --- | --- |
| Backend typecheck | `cd backend && npx tsc --noEmit` | passed |
| Backend build | `cd backend && npm run build` | passed (mail templates copied) |
| Backend tests | `cd backend && npm test -- --silent` | **16 suites / 147 tests passed** (includes new socket and cron-lock tests) |
| Client build | `cd client && NEXT_PUBLIC_SERVER_URI=https://api.super100.online/api/v1 NEXT_PUBLIC_SOCKET_SERVER_URI=https://api.super100.online npm run build` | passed; standalone output emitted |
| Compose validation | `docker compose config --quiet` | passed |

Note: a client build against the local `client/.env` (`http://localhost:5000`) still fails during static prerender of `/courses` and `/sitemap.xml` when no local backend is running. That is a pre-existing build-time API dependency, not a regression; the production-URI build passed.

## 13. Rollout and rollback notes

Rollout:

1. Add the new env values (or rely on defaults) and, if scaling, set `BACKEND_CPUS`/`BACKEND_MEMORY`/`WEB_CONCURRENCY`.
2. Rebuild backend and client images.
3. For a single instance, deploy normally. For multiple instances, add the ingress first, wire `/health/ready`, and use `TRUSTED_PROXY_CIDRS`.
4. Keep `MONGO_AUTO_INDEX=true` until indexes are confirmed; then set `false` and rely on a migration.
5. Observe traffic analytics volume after enabling `TRAFFIC_GET_SAMPLE_RATE` in production (default 0.25).

Rollback:

- Revert the code/image tags. No database migration or data mutation is required by these changes.
- If the IP-block cache causes an operational issue, set `IP_BLOCK_CACHE_TTL_MS=0` and restart; lookups fall back to direct Redis reads.
- If socket throttling is too strict, raise `SOCKET_NOTIFICATION_MAX` / window; the event contract is unchanged.
- If R2 cleanup is noisy or unsupported, set `R2_CLEANUP_ENABLED=false`.

## 14. Files changed by this remediation

- `backend/server.ts`, `backend/app.ts`, `backend/socketServer.ts`
- `backend/utils/db.ts`, `backend/utils/redis.ts`, `backend/utils/ipBlock.ts`, `backend/utils/cron.ts`
- `backend/utils/lifecycle.ts` (new), `backend/utils/r2Cleanup.ts` (new)
- `backend/middleware/error.ts`, `backend/middleware/trafficCollector.ts`
- `backend/services/r2Storage.service.ts`
- `backend/tests/socketSecurity.test.ts` (new), `backend/tests/cronLock.test.ts` (new)
- `backend/.env.example`
- `client/next.config.js`, `client/Dockerfile`
- `client/app/utils/VideoPlayer.tsx` (build-blocking type fix only)
- `docker-compose.yml`
- `reports/performance-audit/LOAD_BALANCING_REMEDIATION.md` (this report)

The working tree also contains unrelated pre-existing changes from earlier work; they were not modified for this remediation and are not described above.
