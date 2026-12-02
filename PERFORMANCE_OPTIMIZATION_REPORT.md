# Performance Optimization Report

**Status:** Phase A observability implemented and locally validated. No production changes, performance optimizations, or before/after benchmark have been completed.

## Reported baseline

The supplied dashboard snapshot is 17,707 requests, 1 unique IP, 2,826 failed requests, 0 blocked requests, and 747 ms average duration. The derived failure share is 15.96%. These production figures were not independently queried. No route-level baseline, percentile distribution, or status-code breakdown was available in the supplied snapshot.

Existing repository load-test figures remain historical, synthetic measurements under different workloads and conditions. They are not a baseline for this Phase A instrumentation and do not establish that the 747 ms average comes from any specific endpoint or dependency.

## Changes implemented

- The existing protected traffic overview now adds normalized route+method counts, mean and approximate P50/P95/P99 response durations, exact status-code counts, and 4xx/5xx totals. Existing response fields remain present.
- The overview now includes current-worker CPU usage, RSS/heap usage, uptime, and event-loop-delay samples. These are per-worker samples, not a cluster-wide aggregate.
- The admin traffic view now offers 5- and 10-minute windows with manual refresh, minute-level timeline buckets for short windows, per-route latency/status tables, and worker-process metrics. It warns when loopback addresses are recorded; it does not change proxy trust automatically.
- `PERFORMANCE_DIAGNOSTICS=true` enables structured per-request spans for wrapped middleware, Mongoose queries/aggregations, Redis commands, Axios calls, and remote media fetches. It is off by default; logs use route templates and omit raw identifiers, query bodies, Redis arguments, and external URLs.
- Added focused tests for route analytics, status counts, process metrics, and opt-in diagnostics.
- No auth, authorization, CSRF, CORS, rate-limit, IP-block, API response, secret, or production setting was weakened or changed.

## Compatibility and interpretation notes

- Route P50/P95/P99 use MongoDB's approximate `$percentile` accumulator, which requires MongoDB 7.0 or later. A local in-memory MongoDB test exercised the aggregation, but the production server version is unknown; verify compatibility before deploying.
- Process metrics are scoped to the worker that handles the traffic-overview request. CPU usage is a delta since that worker's previous sample; it is not a host/container utilization measure.
- The response-time analytics are computed over stored traffic records. They are not a substitute for a controlled load test and do not represent results from a new production run.
- The existing collector records asynchronously after response finish. Its write cost is still unmeasured, so no queue or write-behind behavior was introduced.

## Proxy finding

Express `trust proxy` remains `false`. The existing verified-IP resolver trusts Cloudflare's `CF-Connecting-IP` only when the socket peer is in Cloudflare's configured ranges; it trusts `X-Forwarded-For` only when the immediate peer matches `TRUSTED_PROXY_CIDRS`. If deployment traffic passes through an unconfigured proxy, multiple clients may be attributed to that proxy address. This is a plausible explanation for the one-IP metric, not a production-confirmed cause.

No trust-proxy setting was changed. First identify the actual proxy chain and app socket peer, then configure only the narrow, verified immediate-proxy CIDRs and validate forwarded-header behavior in staging. Do not use blanket Express proxy trust.

## Phase B status

Not executed. There is no verified sanitized staging dataset, deployment MongoDB version/connection limit, matched separate-generator benchmark, or proxy topology available in this checkout. Accordingly:

- The dashboard's full active-quiz question loading and leaderboard cold/warm paths remain unchanged.
- No traffic-collector queue was added because its per-request cost/backpressure has not been measured.
- Mongoose pool sizes/timeouts and indexes remain unchanged; no index was proposed without `explain("executionStats")` from sanitized staging data.
- Khalti and remote-media timeouts remain unchanged; login bcrypt cost and route limits remain unchanged.

These are not claimed as latency improvements or as having met the requested targets.

## Validation and benchmark status

The focused route-analytics test passed, `cd backend && npm run build` passed, `cd client && npm run lint -- --file app/components/Admin/Traffic/TrafficSecurityConsole.tsx` passed, and `cd client && npm run build` passed. The full backend suite previously passed: 14 suites and 116 tests. No same-condition before/after benchmark has been run. Therefore average, P50/P95/P99, RPS, failure percentage, CPU/RSS, and event-loop-delay improvements are all **unknown**.

## Next steps

1. Verify MongoDB server version and run representative aggregation/query `explain("executionStats")` against sanitized staging data.
2. Provide isolated staging plus a genuinely separate load generator; record dataset, request mix, worker count, rate-limit settings, topology, and cache state.
3. Capture identical before/after metrics before approving dashboard query changes or any write-path change.
4. Confirm DB connection ceilings before setting Mongoose pool/timeouts. Preserve security middleware and API contracts throughout.
5. Only claim targets are met when the same-condition measurements demonstrate them.
