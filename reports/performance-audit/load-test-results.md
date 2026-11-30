# Load Testing Results — Super100

**Labels:** `[Measured]` = measured on the isolated staging instance described below; `[Estimated]` = derived from measurements; `[Unknown]` = not measured / not available.

---

## 1. Test environment (actual host inspected)

| Item | Value | Source |
|---|---|---|
| Host CPU | Intel Core i5-6300U, **2 cores / 4 threads**, 2.4 GHz | `/proc/cpuinfo`, `lscpu` |
| RAM | **14 GiB total**, 6.8 GiB available at test time, 4 GiB swap | `free -h` |
| Disk | 937 GiB NVMe, 589 GiB free (34% used) | `df -h` |
| Node version | v24.21.0 (Docker image targets Node 18) | `node -v`, `backend/Dockerfile:1` |
| App processes | Cluster primary + **4 workers** (one per CPU) | `backend/server.ts:28-34` |
| MongoDB | Local Docker container `mongodb`, **no CPU/memory limits** (HostConfig Memory=0, NanoCpus=0) | `docker inspect` |
| Redis | Local `redis-server`, DB index 15, `maxmemory 0`, `noeviction` | `redis-cli info/config` |
| Other load on host | `satkar-*` containers running; laptop/desktop apps; load generator **co-located** with app | `docker ps`, `ss` |
| Network interface speed | `[Unknown]` (`/sys/class/net/eno1/speed` unavailable) | — |
| Production deploy host | `[Unknown]` — workflow references self-hosted runner label `home-server`, path `/home/kapil/apps/Elearning`; not accessible from this checkout | `.github/workflows/deploy.yml` |

**Important:** No production endpoint was tested. The application was started from current TypeScript source with `ts-node` on port 5107 against a **new isolated MongoDB database** (`super100_audit_staging`) and **Redis DB 15**. The existing `lms` database and all other databases were untouched. Synthetic data: 1200 users, 20 quizzes (10 questions each), 600 completed attempts.

To isolate infrastructure capacity from rate limiting, capacity runs used `RATE_LIMIT_GLOBAL_MAX=100000`, `RATE_LIMIT_STRICT_MAX=100000`. A separate run used the real defaults (1000 and 10 per 15 min).

---

## 2. Scripts created

All scripts are in `/reports/performance-audit/`:

| File | Purpose |
|---|---|
| `seed-staging.js` | Seeds isolated synthetic users/quizzes/attempts; drops **only** `super100_audit_staging` |
| `k6-login.js` | Login → logout loop (bcrypt-heavy) |
| `k6-mixed.js` | Login once, then dashboard, filtered quiz list, my-courses, notifications, study-session create |
| `k6-crash-ramp.js` | Staged ramp 50→100→250→500→1000 VUs, dashboard endpoint |
| `k6-rate-limit.js` | 15 login attempts with same IP+email to trigger strict limiter |
| `k6-global-limit.js` | 1100 `/test` requests to trigger global limiter |
| `ws-load.js` | Socket.IO connection load (100/250/500/1000 sockets) |
| `monitor.sh` | Samples node RSS/CPU, MongoDB container CPU/memory, Redis DB size, network counters |
| `run-load-tests.sh` | Orchestrates `quick`, `full`, `ramp`, `ratelimit`, `ws` modes |
| `summarize.js` | Converts k6 v2.3 summary JSON to CSV |
| `start-staging.sh` | Reproduces the isolated staging API with dummy external credentials |
| `mock-media-api.js` | Local stand-in for the external media service used by upload tests |
| `extra-checks.js` | File-upload and DB-endpoint latency checks |
| `results/extra-checks.json`, `results/db-profiler-summary.json`, `results/explain-summary.txt`, `results/summary-confirm-100.json` | Raw results for the added measurements |

Note: k6 is installed as a snap on this host and cannot read `/reports` directly, so the runner copies scripts to `$HOME/audit-k6` and copies results back. The staging API was launched with `ts-node --transpile-only` (the repo's `tsc` build cannot type-check `req.user` unless `backend/@types/custom.d.ts` is loaded) and all external-service credentials were replaced with dummy values; no production service was contacted.

---

## 3. Measured HTTP results

Duration: 60 s per case; 45 s for initial quick pass. `failed_pct` from k6 counts HTTP >=400 **and** timeouts; `2xx/4xx/5xx` counters were custom k6 Counters (blank = zero). Full raw summaries: `summary-*.json`, logs: `k6-*.log`.

### Login workload (POST `/api/v1/login` + logout)

| VUs | Requests | RPS | Avg ms | P50 ms | P95 ms | P99 ms | Failed % | 2xx | Notes |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 50 | 1,720 | 27.5 | 1,301 | 1,526 | 3,321 | 3,599 | 0.00 | 1,720 | `[Measured]` bcrypt dominates |
| 100 | 2,060 | 32.3 | 2,521 | 1,661 | 6,379 | 7,234 | 0.00 | 2,060 | `[Measured]` |
| 250 | 2,460 | 33.4 | 6,495 | 4,956 | 14,561 | 34,486 | 0.00 | 2,460 | `[Measured]` unacceptable latency |
| 500 | 2,522 | 34.2 | 12,439 | 8,722 | 59,935 | 59,999 | **7.30** | 2,338 | `[Measured]` timeouts begin |
| 1,000 | 2,848 | 31.6 | 23,702 | 29,508 | 59,867 | 59,909 | **14.68** | 2,430 | `[Measured]` widespread 60 s timeouts |

Login throughput saturates at ~32–34 RPS regardless of VUs — CPU-bound on bcrypt cost 10 with 4 vCPUs shared with the load generator.

### Mixed workload (dashboard + quiz filter + courses + notifications + create)

| VUs | Requests | RPS | Avg ms | P50 ms | P90 ms | P95 ms | P99 ms | Failed % | 2xx | 4xx | Notes |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 50 | 10,065 | 164.2 | 104 | 52 | 208 | **298** | 823 | 0.00 | 10,065 | 0 | `[Measured]` stable |
| 100 | 12,725 | 207.8 | 278 | 143 | 639 | **848** | 1,979 | 0.00 | 12,725 | 0 | `[Measured]` stable but rising |
| 250 | 13,880 | 221.5 | 907 | 440 | 2,049 | **2,448** | 8,171 | 0.00 | 13,880 | 0 | `[Measured]` degraded |
| 500 | 9,965 | 153.7 | 2,977 | 1,854 | 4,045 | **7,812** | 37,992 | 0.00 | 9,965 | 0 | `[Measured]` severely degraded |
| 1,000 | 6,026 | 83.3 | 10,170 | 3,020 | 59,386 | **59,960** | 60,058 | **16.53** | 5,030 | 402 | `[Measured]` near-unavailable; 402 = mostly 5-min access-token expiry in script, remainder timeouts |

### Staged ramp (dashboard only, 1 min per stage to 1000 VUs + 30 s ramp-down)

| Metric | Value |
|---|---|
| Requests | 19,528 |
| Average RPS | 58.5 |
| Avg / P50 / P90 / P95 / P99 latency | 4,556 / 2,163 / 10,461 / 14,609 / 27,114 ms |
| Failed | 151 / 19,528 = 0.77% (late 401s from 5-minute access-token expiry; no 5xx observed) |
| Max VUs reached | 1,000 |
| Max node CPU (sum across workers, `ps`) | ~201% of 400% |
| Max node RSS | ~2,314 MB |
| Max MongoDB container CPU | ~43.5% |

### Confirmation run at 100 VUs (repeat, 60 s) `[Measured]`

Repeated after restarting staging from source to check run-to-run variance:

| Metric | Value |
|---|---:|
| Requests | 11,055 |
| RPS | 178.5 |
| Avg / P50 / P90 / P95 / P99 | 357 / 155 / 793 / 1,180 / 3,420 ms |
| 2xx / 4xx / 5xx / timeouts | 11,055 / 0 / 0 / 0 |
| Checks passed | 100% |

The same 100-VU case produced P95 848 ms in the original run and 1,180 ms in the confirmation run. **100 VUs is therefore the practical stable ceiling, not a comfortable one**; P95 straddles the 1 s interactive threshold. Raw: `results/k6-confirm-100.log`, `results/summary-confirm-100.json`.

---

## 4. Rate-limit verification `[Measured]`

| Test | Result |
|---|---|
| 15 login attempts, same IP+email, 1 keep-alive connection | Strict limiter: 10 accepted, **429 from attempt #11**, `Retry-After: 877 s` |
| 1100 `/test` requests from one IP, 1 keep-alive connection | Global limiter: **429 from request #1001**, 100/1100 blocked (9.09%) |
| Headers | `RateLimit-Limit: 1000`, `RateLimit-Remaining`, `RateLimit-Reset`, `RateLimit-Policy: 1000;w=900`, `Retry-After` |

Because counters are in-memory per worker, a client opening many connections can multiply these limits by up to the worker count (4 on this host) `[Estimated]`.

---

## 5. WebSocket capacity `[Measured]`

Run with `ws-load.js` (socket.io-client, WebSocket transport, auth token, 8–10 s hold):

| Concurrent sockets | Connected | Failures | Connect P50 | Connect P95 | Max | Wall time to connect all |
|---:|---:|---:|---:|---:|---:|---:|
| 100 | 100 | 0 | 176 ms | 192 ms | 196 ms | 216 ms |
| 250 | 250 | 0 | 546 ms | 599 ms | 638 ms | 738 ms |
| 500 | 500 | 0 | 680 ms | 769 ms | 790 ms | 889 ms |
| 1,000 | 1,000 | 0 | 1,100 ms | 1,173 ms | 1,213 ms | 1,435 ms |

Socket.IO itself is **not** the first bottleneck; Redis pub/sub fan-out and auth-token/session checks are per-connection but cheap compared with bcrypt and dashboard aggregation. 5,000 sockets were **not** tested `[Unknown]`.

### File upload test `[Measured]`

`POST /api/v1/upload-quiz-image` (admin token, 68-byte PNG, local mock media API on 127.0.0.1:5199 so no external service was contacted):

| Case | Requests | Status | Avg | P50 | P95 | Max |
|---|---:|---|---:|---:|---:|---:|
| Sequential | 20 | 201 × 20 | 19 ms | 14 ms | 54 ms | 69 ms |
| 10 concurrent | 10 | 201 × 10 | 72 ms | 92 ms | 103 ms | 103 ms |

This measures multipart parsing, auth/Redis and the media hand-off only. The real media service is remote and its network latency/throughput is `[Unknown]`; large 2 GB uploads were **not** exercised to avoid disk/bandwidth abuse. Throughput was ~10 uploads/s at 68-byte payloads with a local sink — not representative of multi-MB payloads.

---

## 6. Resource monitoring during tests (measured)

| Case | Node CPU max (sum workers) | Node RSS max | MongoDB CPU max | MongoDB mem | Network RX / TX max |
|---|---:|---:|---:|---:|---:|
| login-50 | 119% | 791 MB | 2.8% | — | 0.16 / 0.13 MB/s |
| login-250 | 171% | 1,992 MB | 2.4% | — | 0.17 / 0.16 MB/s |
| login-500 | 188% | 2,640 MB | 3.3% | — | 0.32 / 0.31 MB/s |
| login-1000 | 198% | 2,641 MB | 8.3% | — | 0.20 / 0.17 MB/s |
| mixed-50 | 124% | 1,745 MB | 37.9% | ~153 MB | 8.97 / 5.28 MB/s |
| mixed-100 | 152% | 1,968 MB | 48.6% | ~160 MB | 11.18 / 6.61 MB/s |
| mixed-250 | 175% | 2,617 MB | 63.8% | ~193 MB | 12.08 / 7.11 MB/s |
| mixed-500 | 190% | 2,641 MB | 60.4% | ~218 MB | 8.04 / 4.79 MB/s |
| mixed-1000 | 202% | 2,318 MB | 19.0% | ~220 MB | 3.77 / 2.22 MB/s |

Notes:
- `ps %cpu` is a lifetime average per process, so these are approximate lower bounds; the host reached near-continuous CPU saturation when the load generator and app shared the same 4 threads.
- RAM was never critical (2.6 GB peak of 14 GB total / 6.8 GB available).
- Network was never the bottleneck (~12 MB/s peak on loopback).
- Database query latency **was** measured on the isolated staging DB (below); application-level latency includes DB time.

### Database query latency `[Measured]`

MongoDB profiler (`slowms=1`) was enabled on `super100_audit_staging` only, then 25 HTTP requests were issued (5 each to dashboard, quiz filter, courses, payments, notifications). Raw: `results/db-profiler-summary.json`, `results/explain-summary.txt`.

| DB operation | Count | Avg | P95 | Max | Examined / returned | Plan |
|---|---:|---:|---:|---:|---:|---|
| `attempts` aggregate (cold leaderboard) | 2 | 9 ms | 9 ms | 9 ms | 1,200 docs / 202 rows | **COLLSCAN**, 0 index keys |
| `attempts` getmore for same aggregate | 2 | 5 ms | 8 ms | 8 ms | — / 398 | continuation |
| `subscriptions` query | 1 | 3 ms | 3 ms | 3 ms | 0 / 0 | IXSCAN `{userId:1}` |
| `attempts` user+status+recent query | 5 | 1 ms | 1 ms | 1 ms | 10 keys / 5 | IXSCAN `{userId:1,status:1,createdAt:-1}` |
| `courses` / `notifications` / `payments` reads | — | <1 ms | — | 2 ms | 0–20 | mostly empty collections |

`explain("executionStats")` on the synthetic 1,200-user / 600-attempt dataset:

- `quizzes.find({isActive:true, category:"Physics"})` used `isActive_1_createdAt_-1` but still examined **20 docs to return 10** — the seeded compound index `{isActive:1, category:1, createdAt:-1}` is missing.
- `users.find({email:...})` used the unique `email_1` index (1 doc examined) — good.
- `attempts.find({userId,status}).sort({createdAt:-1}).limit(5)` used the existing compound index (0–10 keys examined) — good.
- Leaderboard aggregation `{status:"completed"}` → `$group` used a collection **scan** of all 600 attempts (3 ms at this size). Extrapolation to production scale is `[Estimated]`.

Corresponding HTTP latency for those endpoints (5 requests each): dashboard avg 78 ms / P95 147 ms, quiz filter avg 22 ms / P95 64 ms, courses 5 ms, payments 10 ms, notifications 6 ms. All returned 200.

---

## 7. Crash point / first bottleneck

| Signal | Observed at | Evidence |
|---|---|---|
| P95 > 1 s | ~100 VUs mixed (848 ms), clearly by 250 VUs (2.45 s) | `[Measured]` |
| P95 > 2 s (unacceptable for interactive use) | **250 VUs** mixed | `[Measured]` |
| Timeouts / 60 s stalls | Login 500 VUs (7.3% failed), login 1000 VUs (14.7%), mixed 1000 VUs (16.5%) | `[Measured]` |
| HTTP 429 increase | With default limits: login strict limiter at 10 attempts/IP+email, global at 1000 requests/IP+token within 15 min | `[Measured]` |
| HTTP 5xx | **None observed** in any run | `[Measured]` |
| DB connections exhausted | Not observed; no explicit pool limit configured, Mongoose defaults used | `[Unknown]` |
| CPU critical | App workers ~200% of 400% plus load generator; co-located saturation | `[Measured]` |
| RAM critical | No | `[Measured]` |
| WebSocket failure | None up to 1000 sockets | `[Measured]` |
| Application unavailable | Effectively at **1000 active API VUs** (P95 ~60 s, 16.5% failures) | `[Measured]` |

**First bottleneck:** CPU + serialization on authentication (bcrypt cost 10) and dashboard aggregation, amplified by running the load generator on the same 4-thread host. Database CPU peaked at ~64%, so MongoDB was not the first hard limit, but its unbounded list queries and cold leaderboard aggregate are the next scaling wall.

**Maximum stable tested load:** 100 concurrent active VUs (zero errors; P95 0.85–1.18 s across two runs). 250 VUs remained error-free but with P95 2.45 s (degraded). 1000 VUs is the observed breakdown point for active API traffic.

---

## 8. Threats to validity / not tested

- Load generator co-located with app → results are conservative; an isolated generator would likely improve numbers, but this is **unmeasured**.
- App run via `ts-node` (source), not compiled `build/`; startup/transpile overhead only, steady-state should be similar `[Estimated]`.
- Only small 68-byte uploads against a **local mock** media API were exercised; real remote media latency, multi-MB/2 GB uploads, Zoom/Khalti/VdoCipher calls and email sending were not exercised (would require real credentials and external side effects).
- No 5,000-user HTTP test, no 5,000-socket test, no WAN test, no multi-node/load-balancer test.
- MongoDB profiling was done on the small synthetic staging dataset (1,200 users / 600 attempts); index plans are verified there, but absolute query cost at production data volume is `[Unknown]`.
- App was run via `ts-node --transpile-only` with dummy external credentials; compiled Docker image behavior is `[Estimated]` to be equivalent at steady state.
- Access tokens expire in 5 minutes; long scripts without refresh produce 401s. Real clients that refresh tokens will not see those 401s.

## 9. Compiled single-process catalog benchmark `[Measured]` (2026-12-01)

A fresh local benchmark was run against the compiled backend using isolated MongoDB (`super100_capacity_test`) and Redis instances. It did not contact production services or use production data. The API ran as **one Node.js process** on loopback; global and strict rate-limit thresholds were raised only for this isolated run.

The k6 scenario staged load up to 100 virtual users for 40 seconds and repeatedly requested `GET /api/v1/get-courses` with 20 synthetic courses. This exercised the real route, MongoDB query, Redis global limiter, traffic collector and IP-reputation writes.

| Metric | Result |
|---|---:|
| Requests completed | 2,939 |
| Average throughput | 73.46 requests/s |
| Average latency | 546 ms |
| P50 / P90 / P95 latency | 471 / 1,097 / 1,242 ms |
| Maximum latency | 2,189 ms |
| Failed requests | 0 / 2,939 |
| Checks passed | 2,939 / 2,939 |
| Highest configured virtual-user level | 100 |

This is **not** a measurement of 73 requests per second of arbitrary real-user activity, nor does it establish a production concurrency ceiling. It covers one lightweight, anonymous catalog-read workload on one application process with a small dataset. Authentication, bcrypt, course dashboards, writes, payments, uploads, WebSockets, multi-instance behavior and production hardware were not measured in this run. The report's earlier mixed-workload and login results remain more relevant for those paths. The k6 summary did not provide a valid P99 value for this run, so none is reported.
