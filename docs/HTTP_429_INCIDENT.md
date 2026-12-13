# Super100 production HTTP 429 investigation

## Findings

The Express API in this checkout has a confirmed shared-quota failure mode. Its global middleware executes before route authentication and charges the resolved IP for `/api/v1/me`, `/api/v1/cee-rankers`, `/api/v1/login`, `/api/v1/refreshtoken`, and most other API routes. A few quiz routes use a signed-user key. Neither reported GET has a route-specific limiter. Two users with valid sessions still share the global allowance for `/me` when Express resolves them to the same IP. Anonymous traffic can consume that allowance ahead of them. Separate login, registration, OTP, reset and refresh limits still apply, as do the video, payment, upload, quiz-submission, chat, admin and page-view limits.

Each quota uses a Redis namespace shared across Node workers. The Redis store increments atomically and sets an expiry when the window starts. Express sends a JSON `RATE_LIMITED` response with `Retry-After` on exhaustion and a `503` if it cannot use the limiter store. With default settings, other traffic can spend the 1,000-request allowance before an individual opens the app. The user then hits a 429 on their first counted request until that bucket expires. This mechanism accounts for the symptom if the historical responses came from the Express limiter.

### Live evidence on 2026-12-13

| Request | Status | RateLimit-Limit | Remaining | Reset in seconds | Cloudflare Ray ID |
| --- | ---: | ---: | ---: | ---: | --- |
| `GET /health/ready` | 200 | — | — | — | `a695f10aee8189ce-KTM` |
| `GET /api/v1/me` without credentials | 401 | 1000 | 773 | 172 | `a695f110b9e5bd45-KTM` |
| `GET /api/v1/cee-rankers` | 200 | 1000 | 772 | 172 | `a695f1132df5bd45-KTM` |

These sequential requests used one network. Both API reads consumed the same live quota. All responses passed through Cloudflare. The probes captured neither a 429 nor a failing readiness check. The emitter of the historical 429s, the key used during the incidents, and any coincident restart remain unverified.

### Deployment revision

GitHub `development` was verified at `575f2bb`, which merged this checkout's `30bccbd` baseline. The API entry point, Redis limiter, proxy resolver, mobile auth and HTTP client match that baseline. The operator confirmed the live origin runs Nginx and a directly PM2-managed Express backend. The repository's image-based workflow does not identify the active PM2 release. The running script, working directory and revision need to be read from the host.

### Mobile and web request paths

- The Expo Router root mounts one auth provider. A fresh launch without a saved session skips `/me` and routes to onboarding or login. The login component sends `POST /login` on submission and guards against double submission. A saved session triggers `fetchCurrentUserOnce()`, which deduplicates concurrent callers. A 429 during restore keeps the saved session. Current login-screen code displays a 429 banner only after submission. An immediate banner needs a trace from the affected installed build, including the route actually shown, the app version and the counterpart request.
- `CeeRankers.load()` requests `/cee-rankers` on rankers-view focus, pull-to-refresh and manual retry. It can refetch on revisits and allows overlapping triggers. It has no login dependency. The controller queries MongoDB on every request. The model declares a year index, and the production query plan remains unverified.
- Mobile uses `fetch`. There is one immediate retry for a GET network failure, at most one auth refresh retry per request, and a shared in-flight refresh promise. A returned 429 exits the request loop. The client currently discards `Retry-After`. The foreground notification fallback can poll while authenticated. Its AppState listener does not request either reported endpoint.
- A returning user with an expired access token can be signed out on a transient refresh failure. If `/me` returns 401 and `/refreshtoken` returns 429, 5xx or a network error, `refreshSession()` returns `false`. The request handler then rethrows the first 401. `fetchCurrentUser()` interprets that 401 as a lost session and the auth provider clears local credentials. This is a separate, traceable launch failure path. Its role in the reported 429s remains unverified.
- The Next.js app uses RTK Query. Its app provider checks `/me` on hydration even for guests. Other subscribers use the same query key, so RTK Query can share their request and result. The public homepage rankers strip and dedicated rankers page both subscribe to the same `cee-rankers` query. A live trace is needed to determine how much web traffic contributes to any saturated shared quota.

### Origin and capacity

- Express disables generic proxy trust and uses a separate resolver. `CF-Connecting-IP` is accepted when the socket peer is in a Cloudflare range. An explicitly trusted non-Cloudflare peer is resolved through the forwarded chain. An unrecognized peer is used as the client IP. A tunnel, local proxy or Nginx hop with a missing trust entry can therefore collapse visitors into one bucket. Correctly identified users on the same carrier NAT can also legitimately share one resolved IP. Verify the deployed ingress chain before editing the trust list. [Cloudflare forwarding and origin trust documentation](https://developers.cloudflare.com/fundamentals/reference/http-headers/)
- PM2 manages the production Express process. The repository server can also fork Node cluster workers and respawn them independently of PM2. The actual startup mode, process history, systemd unit and worker exits remain unverified. The configured homeserver SSH alias rejected authentication and the Hostinger VPS connection timed out. Host CPU, memory, disk, OOM events, Nginx upstream status and timeouts, Cloudflare rules, Redis counters and MongoDB utilization remain unverified.
- MongoDB/Mongoose is the database. The default maximum pool size is 30 per process and the checkout wait is 5 seconds. The two API workers and job primary each connect. Redis handles shared quotas, sessions and some caches. Readiness checks MongoDB connection state and Redis ping, and does not measure MongoDB pool checkout pressure. Existing traffic analytics samples successful reads and uses a bounded async queue. Its counts can understate traffic during an incident and it has no per-request limiter attribution.
- The `/me` controller calls the asynchronous `getUserById()` service without awaiting or returning it. A failed MongoDB fallback or invalid cache JSON can escape the request handler as an unhandled rejection. The worker shutdown policy can then take that worker offline. The generic Express error handler also logs raw error objects and returns some underlying message strings. No production worker exit has been linked to this path.

## Diagnostic rollout

The opt-in `RATE_LIMIT_DIAGNOSTICS=true` setting adds an origin-generated `X-Request-Id` and a `rate_limit.request` JSON event for `/api/v1/me`, `/api/v1/cee-rankers`, `/api/v1/login` and `/api/v1/refreshtoken`. The event includes duration, status, PID, last limiter and key scope, quota headers, and a specific reason for Express quota exhaustion or Redis store failure. It records whether forwarding headers were present, whether the peer was trusted and whether the resolved client address matched the socket peer. The Ray ID is a correlation hint to match against Cloudflare records. IP and user identifiers are HMAC fingerprints. Logs omit request queries, bodies, credentials, raw IPs and raw user IDs. Each worker caps 429/5xx events and other events separately at 120 per minute, with a marker when either cap is hit. Treat the fingerprints as restricted incident data and switch the flag off after collecting the incident window.

The diagnostics remain local. Use the [PM2 verification runbook](PRODUCTION_PROXY_IP_VERIFICATION.md) to identify the live script and app configuration one read-only step at a time. The diagnostic release requires separate approval and confirmation of the app's release mechanism.

### Evidence needed during an incident

1. Capture UTC time, app build, installed screen, request method and path, status, Ray ID, request ID, `Retry-After`, and whether the body contains `RATE_LIMITED`. Capture network class and test from independent Wi-Fi and mobile connections during the same window. Keep credentials and raw personal information out of the incident export.
2. Match the Ray ID in Cloudflare Security Events or request logs. If Nginx fronts Express, compare its downstream status, upstream status, timing and rate-limit outcome for that same request. Verify the actual proxy/tunnel peer, sanitized forwarding chain, and effective `TRUSTED_PROXY_CIDRS`. A `Server: cloudflare` header alone cannot identify the emitter. [Cloudflare HTTP 429 documentation](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/4xx-client-error/error-429/)
3. Match the origin request ID and look for `reason=quota_exhausted`. If two independent networks have the same client and peer fingerprints and resolve to the peer despite forwarded headers, inspect that ingress hop. If client fingerprints differ across networks but match for users on the same known NAT, measure the NAT cohort's consumption. An edge rate-limit event with zero origin dispatch attributes that response to the edge. Check for diagnostic cap markers before interpreting incomplete origin logs.
4. In the same UTC window, compare host CPU, available RAM, disk, PM2 restart history, systemd events, worker exits, Redis failures, MongoDB checkout failures, and 5xx/timeout counts. Collect database active connections and limits from the production MongoDB provider. Use historical metrics for correlation and current process statistics for context.

PM2 app status, application and supervisor logs, systemd startup history, and the effective Nginx API vhost are covered in the [PM2 verification runbook](PRODUCTION_PROXY_IP_VERIFICATION.md). Its release section records the prerequisites for deployment and rollback once the failing hop is confirmed.

No permanent fix has been selected. The captured rejection should drive the change. Candidate changes include configuring a verified ingress hop, separating authenticated and anonymous quotas while preserving abuse controls, and deduplicating repeated public rankers reads. Validate the chosen fix on isolated staging using same-IP and independent-network cohorts before deployment.

## Verification

The backend and Expo type checks and all 167 backend tests across 19 suites passed. The suite used a temporary local Redis and the system MongoDB 8.0.32 binary. A new test issued concurrent `/me` and `/cee-rankers` requests through Express at the same IP, exhausted the shared Redis quota, and verified the 429 body, retry delay, request ID and sanitized JSON log. Existing tests cover shared counters, quota expiration, forwarded-header handling, Redis unavailability, readiness and authentication. Production restart and outage correlations, installed-app launch/login/logout, foreground/background behavior and independent mobile networks remain unverified. No diagnostic release was deployed.

### Files inspected

| Area | Main files |
| --- | --- |
| Expo | `super100/package.json`, `app.json`, `eas.json`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/(tabs)/_layout.tsx`, `hooks/useAuth.tsx`, `utils/api.ts`, `utils/storage.ts`, `screens/auth/login.screen.tsx`, `screens/leaderboard/leaderboard.screen.tsx`, `components/notifications/notifications.host.tsx` |
| Next.js | `client/package.json`, `next.config.js`, `app/AppProviders.tsx`, `redux/features/api/apiSlice.ts`, `redux/features/student/studentApi.ts`, `app/components/Route/RankersStrip.tsx`, `app/cee-rankers/page.tsx` |
| Express | `backend/app.ts`, `server.ts`, `routes/user.route.ts`, `routes/leaderboard.route.ts`, `controllers/user.controller.ts`, `controllers/ceeRanker.controller.ts`, `models/ceeRanker.model.ts`, `services/user.service.ts`, `middleware/auth.ts`, `middleware/error.ts`, `middleware/trafficCollector.ts`, `utils/rateLimit.ts`, `utils/proxySecurity.ts`, `utils/session.ts`, `utils/redis.ts`, `utils/db.ts`, `utils/performanceDiagnostics.ts`, `.env.example` |
| Deployment | `docker-compose.yml`, `backend/Dockerfile`, `client/Dockerfile`, `.github/workflows/deploy.yml`, `docs/LOAD_BALANCING_LIMITS_AUDIT.md`, `reports/performance-audit/PRODUCTION_DEPLOYMENT_GUIDE.md` |
