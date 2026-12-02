# Solo Server Performance Audit

**Audit date:** 2026-12-02

**Mode:** Source/configuration review plus local Phase A observability changes. No production services, databases, or external APIs were contacted, and no production configuration or data was changed.

## Executive summary

The dashboard reports **17,707 requests, 1 unique IP, 2,826 failed requests, 0 blocked requests, and 747 ms average response time**. These figures are user-supplied and were not independently queried from production. The failed count is **15.96%** of requests, but the dashboard defines a failed request as any HTTP status `>= 400`; that includes client errors, authorization errors, not-found responses, throttling, and server errors.

A newer user-supplied dashboard snapshot reports **18,973 requests, 1 unique IP, 2,920 failed requests (15.39%), 0 blocked requests, and 750 ms average response time**. Its selected period was not confirmed, and it is not an independently measured benchmark. The screenshot still showed the 7/30/90-day selector; the newer 5/10-minute controls have only been pushed to the `security` branch and have not been deployed.

The 747 ms average cannot be attributed to an endpoint or a specific dependency from this aggregate. The dashboard records an overall average and status counts, not endpoint latency percentiles, database spans, or external-service spans. Production request logs and runtime metrics were not available in this read-only checkout.

Existing isolated load tests do provide useful signals, but they are **not production measurements** and used different workloads and hardware conditions:

- `GET /api/v1/get-courses`, one compiled application process and a synthetic dataset, staged to 100 VUs: average **546 ms**, P50 **471 ms**, P95 **1,242 ms**, 2,939 requests, 73.46 RPS, no failures. P99 was not reported.
- `POST /api/v1/login`, 50 VUs in an earlier isolated run: average **1,301 ms**, P95 **3,321 ms**, P99 **3,599 ms**, 27.5 RPS. The report attributes this CPU-heavy path to bcrypt.
- A mixed synthetic workload at 50 VUs measured average **104 ms**, P95 **298 ms**, P99 **823 ms**; at 100 VUs it measured average **278 ms**, P95 **848 ms**, P99 **1,979 ms**. A repeat 100-VU run measured average **357 ms**, P95 **1,180 ms**, P99 **3,420 ms**.

These runs show load-sensitive latency and a slow catalog-read result under one specific 100-VU test. They do not prove which endpoint or dependency produced the dashboard's 747 ms.

## Scope and evidence quality

Reviewed backend entry points, middleware, request analytics, route-level limiters, database/cache setup, representative high-cost controllers/services/models, deployment configuration, frontend API request behavior, and the repository's existing audit/load-test reports. Dependency/build output and local environment backups were excluded.

Evidence labels:

- **Reported:** supplied by the user or present in an existing test report.
- **Source-confirmed:** verified in the current checked-out source/configuration.
- **Unknown:** requires production telemetry, live database plans, or a controlled current benchmark.

The previous audit documents contain stale statements. For example, current source uses a Redis-backed rate-limit store, and the current Compose file defines service health checks. Current source takes precedence over those older claims.

## What the dashboard measures

The API traffic collector starts timing before CORS, IP-block enforcement, the global rate limiter, body parsing, authentication, and route handling, then records duration when the response finishes. It writes the traffic record and reputation/risk updates asynchronously after the response's `finish` event. Consequently, this duration includes synchronous/in-request middleware and route work, but not the collector's own post-response database writes for that same request. Those writes still consume shared resources and can affect later requests under load; their cost has not been measured.

The protected traffic overview now adds route+method counts, mean and approximate P50/P95/P99 latency, exact status-code counts, and 4xx/5xx totals, while retaining existing response fields. The admin view exposes these route/process metrics and supports 5- and 10-minute windows; timelines use minute buckets for ranges up to one day. The percentiles use MongoDB's `$percentile` accumulator (MongoDB 7.0+); production MongoDB version compatibility has not been verified. These are retrospective aggregates over collected traffic, not a live benchmark. The supplied 2,826 failures still need a production status breakdown for attribution.

`PERFORMANCE_DIAGNOSTICS=true` enables per-request structured timing spans for wrapped middleware, Mongoose queries/aggregations, Redis commands, Axios requests, and remote media fetches. It is off by default. Logs use Express route templates and omit raw query bodies, Redis arguments, and external URLs. Process CPU/RSS and event-loop-delay samples are included in the existing protected traffic overview and are scoped to the worker serving that overview request.

The reported single unique IP may reflect actual traffic, a proxy IP, or the configured proxy-header policy; it is not proof of one user. Express `trust proxy` is deliberately `false`. Client IPs are resolved separately: Cloudflare's `CF-Connecting-IP` is accepted only when the socket peer is in Cloudflare's known ranges; `X-Forwarded-For` is walked only when the immediate socket peer matches `TRUSTED_PROXY_CIDRS`. If traffic arrives through an unconfigured reverse proxy/load balancer, requests may all be attributed to that proxy's address. This is a plausible explanation, not a finding about production topology.

**Proxy recommendation (not applied):** identify the actual app socket peer and every proxy hop from deployment configuration, then set `TRUSTED_PROXY_CIDRS` only to the narrow egress CIDRs of trusted immediate proxies and verify the forwarded chain in staging. If the app is directly behind Cloudflare, verify the peer is a Cloudflare address and that `CF-Connecting-IP` is preserved. Do not set Express `trust proxy` broadly or trust client-supplied forwarding headers.

## Current architecture and request path

- Express 4 / TypeScript API; Node cluster forks `os.cpus().length` workers.
- MongoDB through Mongoose; Redis backs route-specific/global limiters, session/cache features, Socket.IO fan-out, and IP-block lookups.
- API middleware performs verified-IP processing, asynchronous traffic collection, CORS checks, IP-block checks, global rate limiting, JSON parsing, cookies/CSRF, then route handlers.
- The IP-block middleware checks Redis on API requests. The global limiter also uses Redis. Authenticated routes may perform session/user lookups.
- Redis and MongoDB are both required by the readiness endpoint. Compose has backend/client health checks and restart policies, but no declared CPU or memory limits.
- No production PM2, reverse-proxy, Cloudflare rules, database telemetry, or host metrics were accessible from this checkout.

## Endpoint findings

| Method and URL | Available measurement | Database / external timing | Assessment |
|---|---|---|---|
| `GET /api/v1/get-courses` | Existing isolated compiled test: avg 546 ms, P50 471 ms, P95 1,242 ms, max 2,189 ms at up to 100 VUs; P99 unavailable. | No separate per-request database timing in this run. | Slowest precisely identified non-login endpoint in the available single-endpoint benchmark. Synthetic data, local setup, and load-generator placement limit applicability. |
| `POST /api/v1/login` | Existing isolated run: at 50 VUs avg 1,301 ms, P95 3,321 ms, P99 3,599 ms. Throughput was 27.5 RPS. | No endpoint-level DB/external breakdown. | bcrypt password comparison is a source-confirmed CPU-intensive operation and the previous isolated report observed CPU-bound login throughput. |
| `GET /api/v1/my-dashboard` | Existing staging smoke sample: 5 requests, avg 78 ms, P95 147 ms. No meaningful P99. | Historical synthetic DB profiler: cold leaderboard aggregation averaged 9 ms over only two operations; not a production measurement. | Source issues seven concurrent operations, including an uncached leaderboard lookup and loading all active quizzes with their question documents. High-load endpoint percentiles were not isolated. |
| Quiz filter, payment read, notification read | Historical report gives only small-sample latency summaries and does not preserve exact request URLs/methods for all cases. | Historical synthetic profiler only. | Insufficient evidence for a reliable current endpoint ranking or production latency claim. |
| Payment, media, Zoom, push, upload routes | No representative production measurements. | Khalti Axios calls have no explicit timeout in the current payment service; media URL fetch has no explicit abort timeout. Zoom and push calls specify timeouts. | External latency may dominate these specific routes, but is not a general explanation for the 747 ms dashboard mean. Large video uploads are streamed to a temporary file with a 10 GiB route limit; direct multipart-to-R2 endpoints also exist. |

No measured production per-endpoint averages, P95/P99, error rates, database timings, or external API timings are available.

## Bottlenecks and risks found in source

1. **Request path has multiple network-dependent middleware checks — source-confirmed, production impact unknown.** IP-block lookup performs Redis set/key lookups and the shared rate limiter uses Redis. Authentication/session paths can add more Redis and database operations. Their actual latency depends on production network placement and Redis health.
2. **Traffic collection writes on every API response — source-confirmed, contribution unmeasured.** A request triggers a traffic-log insert, IP reputation update, and Redis risk-counter processing after response completion. This does not add its own write time to the same response's recorded duration, but can create MongoDB/Redis/event-loop contention for subsequent traffic.
3. **Dashboard reads more data than its response needs — source-confirmed.** It fetches active quizzes with full question arrays to build five recommendations and invokes the leaderboard on each request. The leaderboard has Redis caching, but cache misses aggregate completed attempts and hydrate users.
4. **Database connection pool and query plan configuration need verification — source-confirmed / production unknown.** The active `mongoose.connect` call has no explicit pool/time-out options. The `Attempt` model's declared indexes do not include the `{userId, status, createdAt}` shape used by the dashboard's recent-attempt query, nor a status-leading index for completed-attempt aggregation. Whether existing production indexes compensate is unknown; inspect `explain("executionStats")` before any index change.
5. **Some list/query paths are likely to grow with data volume — source-confirmed.** Existing audit notes and current source show unbounded or broad list reads, analytics counts, and aggregation paths. Their production cost depends on collection sizes, indexes, query shapes, and call frequency.
6. **External dependency timeouts are inconsistent — source-confirmed.** Some paths have bounded Axios timeouts; Khalti calls and remote media `fetch` do not set an explicit timeout in the current code.
7. **Worker/resource sizing is not constrained by repository deployment config — source-confirmed.** The server creates one worker per reported CPU, while Compose declares no CPU/memory caps. Production host CPU/RAM, cgroup limits, event-loop lag, disk I/O, network, Mongo pool use, and Redis latency are unknown.
8. **Frontend request volume may be amplified by mount/refetch behavior — source-confirmed, impact unmeasured.** RTK Query has no custom retry wrapper; some views refetch on mount, the home popup polls every two minutes, and mobile notifications poll every 30 seconds. No evidence currently ties these to the reported total or latency.

## Failed-request interpretation

The dashboard counts every HTTP status `>= 400` as failed. Required next split is by status and route: 400/401/403/404/408/429 versus 500/502/503/504, plus connection/timeouts not represented by completed HTTP responses. The stored traffic overview already groups status codes, but the actual production breakdown was not supplied.

Possible meanings (not conclusions about the 2,826 requests):

- 400/401/403/404 can be client/auth/route/access failures.
- 429 is rate limiting and must not be “fixed” by disabling protection.
- 500/502/503/504 suggest application/dependency/proxy availability problems but require logs/traces for attribution.
- The existing isolated load tests reported no 5xx; they do not establish production's failure mix.

## Resource audit limitations

No live production shell, metrics endpoint, database profiler, Redis telemetry, PM2 status, Docker host metrics, proxy configuration, or Cloudflare analytics were available. Prior repository reports describe an inspected local test host and synthetic isolated runs; those are historical test results, not a current production resource snapshot. Do not infer production CPU/RAM pressure or raise server resources based on this evidence.

## Proposed next steps

1. Use the new protected route/status analytics to export the relevant normalized endpoint, method, status, and percentile breakdown; reconcile the one-IP value with the trusted proxy path before interpreting it.
2. Enable `PERFORMANCE_DIAGNOSTICS` only in an isolated staging run to capture middleware, MongoDB, Redis, and external-call spans. Check worker event-loop delay, CPU/RSS, container limits, and database connection counts over the same window.
3. Run a controlled before/after staging benchmark with a separate generator, matching request mix, dataset, rate limits, worker count, and topology. No such matched run has been completed for these changes.
4. Validate hot MongoDB query plans against a sanitized production-like dataset before considering indexes or pagination changes.
5. After baseline evidence is captured, prioritize dashboard projection/cache behavior, traffic-collector write cost, and query/pool tuning. Keep auth, authorization, CORS, rate limits, payment semantics, and existing API contracts intact.
