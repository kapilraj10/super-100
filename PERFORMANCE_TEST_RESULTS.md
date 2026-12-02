# Performance Test Results

**Date:** 2026-12-02

**Current phase:** Step 0 baseline preparation. Local tests/build passed and a k6 mix script was syntax-checked, but it has not sent requests because a separate generator and safe staging invocation were unavailable. No production endpoint was contacted.

## User-reported dashboard snapshot

| Metric | Value | Evidence |
|---|---:|---|
| Total requests | 17,707 | Supplied by user |
| Unique IPs | 1 | Supplied by user; proxy attribution not verified |
| Failed requests | 2,826 (15.96%) | Supplied by user; dashboard defines failures as HTTP status `>=400` |
| Blocked requests | 0 | Supplied by user |
| Average response time | 747 ms | Supplied by user |
| P50 / P95 / P99 | Not provided | Unknown |
| Requests per second | Not provided | Unknown |
| CPU / RAM / disk / network / DB connections | Not provided | Unknown |
| Status-code breakdown | Not provided | Unknown |

These are not a before/after benchmark and have not been independently reproduced. The failed total cannot be interpreted as 2,826 server failures without the status breakdown.

## Latest user-reported snapshot

| Metric | Value | Evidence |
|---|---:|---|
| Total requests | 18,973 | Supplied by user |
| Unique IPs | 1 | Supplied by user; `127.0.0.1` was shown in the IP table |
| Failed requests | 2,920 (15.39%) | Supplied by user; HTTP status mix unavailable |
| Blocked requests | 0 | Supplied by user |
| Average response time | 750 ms | Supplied by user |
| Selected time period | Unknown | The screenshot showed 7/30/90-day choices |

This dashboard snapshot is not the k6 baseline and does not establish a VPS bottleneck.

## Prior isolated test results in the repository

The following measurements are transcribed from the existing `reports/performance-audit/load-test-results.md`. They used isolated synthetic data and local infrastructure, not production. Their workloads are not directly comparable to the supplied dashboard snapshot.

### Compiled catalog endpoint benchmark

| Method and URL | Requests | Offered load | Avg | P50 | P90 | P95 | P99 | Max | Failures |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/v1/get-courses` | 2,939 | staged to 100 VUs; 73.46 completed RPS | 546 ms | 471 ms | 1,097 ms | 1,242 ms | Not reported | 2,189 ms | 0 |

The benchmark used one compiled API process, 20 synthetic courses, and isolated MongoDB/Redis. It included the real route, global Redis limiter, traffic collector, and IP-reputation writes. No P99 was available in the source summary.

### Login workload

| Method and URL | VUs | Requests | RPS | Avg | P95 | P99 | Failed |
|---|---:|---:|---:|---:|---:|---:|---:|
| `POST /api/v1/login` | 50 | 1,720 | 27.5 | 1,301 ms | 3,321 ms | 3,599 ms | 0% |

This is an isolated bcrypt-heavy test. At higher concurrency, the older report observed increasing latency and timeouts; those tests shared host CPU with the load generator.

### Mixed synthetic API workload

| VUs | Requests | RPS | Avg | P50 | P95 | P99 | Failed |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 50 | 10,065 | 164.2 | 104 ms | 52 ms | 298 ms | 823 ms | 0% |
| 100 | 12,725 | 207.8 | 278 ms | 143 ms | 848 ms | 1,979 ms | 0% |
| 100 (repeat) | 11,055 | 178.5 | 357 ms | 155 ms | 1,180 ms | 3,420 ms | 0% |
| 250 | 13,880 | 221.5 | 907 ms | 440 ms | 2,448 ms | 8,171 ms | 0% |
| 500 | 9,965 | 153.7 | 2,977 ms | 1,854 ms | 7,812 ms | 37,992 ms | 0% |
| 1,000 | 6,026 | 83.3 | 10,170 ms | 3,020 ms | 59,960 ms | 60,058 ms | 16.53% |

The 1,000-VU report attributes failures to timeouts and test-client token expiry. These results are not a diagnosis of the 2,826 user-reported failures.

### Low-sample endpoint timings

An earlier isolated profiler run issued only five requests per endpoint and reported: dashboard average 78 ms / P95 147 ms; quiz filter average 22 ms / P95 64 ms; courses 5 ms; payments 10 ms; notifications 6 ms. These tiny samples are not suitable for ranking production endpoints. The report did not preserve exact method/URL for every case or valid P99.

## Current-run and before/after status

| Result | Status |
|---|---|
| Backend test suite | Passed: 14 suites, 116 tests (`cd backend && npm test`) |
| Backend production build | Passed (`cd backend && npm run build`) |
| Client TypeScript baseline | Passed (`cd client && npx tsc --noEmit`) |
| Recent-window aggregation test | Passed (`cd backend && npm test -- --runTestsByPath tests/performanceMetrics.test.ts`) |
| Traffic dashboard lint/build | Passed (`cd client && npm run lint -- --file app/components/Admin/Traffic/TrafficSecurityConsole.tsx`; `cd client && npm run build`) |
| k6 script | Created at `reports/performance-audit/k6-realistic-mix.js`; `k6 inspect` passed with placeholders; no HTTP requests sent |
| Same-condition production baseline | Not run; production access/telemetry unavailable |
| New isolated staging benchmark | Not run; separate generator command/host and safe staging target were not available |
| Before/after comparison | Not available; no latency optimization was applied |
| Normal-route average <200 ms achieved | **Not established** |
| Target P95 <500 ms achieved | **Not established** |
| Target P99 <1,000 ms achieved | **Not established** |
| Login P95 <1,500 ms achieved | **Not established** |
| Production failure reduction achieved | **Not established** |

## Required next benchmark

Run the same representative mix before and after any approved change, from a separate generator against isolated staging. Preserve production-equivalent authentication, authorization, CSRF/CORS, rate limits, and middleware. Record per-route status, average/P50/P95/P99, RPS, timeouts, 4xx/5xx counts, CPU/RSS, MongoDB query and connection metrics, Redis latency, and event-loop delay. Record dataset size, runtime/build, worker count, topology, test duration, and cache state so results are comparable.
