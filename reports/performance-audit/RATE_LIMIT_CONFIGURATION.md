# Redis-backed Rate Limiting

## Architecture

- Every limiter uses `express-rate-limit` with `rate-limit-redis`; each
  application process shares counters through the configured Redis service.
- All workers and instances that must enforce a common limit need the same
  `REDIS_URL`/Redis database and limiter namespace. Redis script operations
  atomically increment counters and set a TTL.
- Redis command and connection timeouts are bounded. If Redis cannot serve a
  limiter request, the request fails closed with HTTP `503`; there is no
  process-local or unprotected fallback.
- Exceeded limits return HTTP `429`, a `Retry-After` header, and the stable
  `RATE_LIMITED` response code.
- The global limiter keys requests by the verified socket/proxy client IP. Route
  limiters use the authenticated user ID where available; otherwise they use
  a keyed HMAC of submitted email, phone, activation code, or refresh token,
  falling back to the verified client IP. Raw email addresses and tokens are
  never used as Redis keys.

Express proxy trust is disabled. The API accepts `CF-Connecting-IP` only when
the socket peer matches an official Cloudflare CIDR; otherwise the socket peer
is used. Additional direct proxies must be explicitly configured with
`TRUSTED_PROXY_CIDRS`, and their forwarding chain must be safely maintained.
`TRUST_PROXY_HOPS` is not used. See
[`CLOUDFLARE_PROXY_SECURITY.md`](./CLOUDFLARE_PROXY_SECURITY.md) for topology
requirements and range updates.

Set `RATE_LIMIT_HASH_SECRET` to a unique random secret where possible. If it is
unset, the service uses `ACCESS_TOKEN` for HMAC key derivation. All instances
must use the same value or their identifier-based counters will diverge.
Changing it changes the Redis keys and resets those counters.

## Protected routes and defaults

Values below are the defaults; each can be overridden with the listed
environment variables. Limits are per selected key within the window.

| Area | Route coverage | Default |
|---|---|---|
| Global API | All API routes mounted under `/api/v1` | 1,000 / 15 min (`RATE_LIMIT_GLOBAL_MAX`, `RATE_LIMIT_GLOBAL_WINDOW_MS`) |
| Login | `/login` | 10 / 15 min (`RATE_LIMIT_LOGIN_MAX`, `RATE_LIMIT_LOGIN_WINDOW_MS`) |
| Registration | `/registration` | 5 / hour (`RATE_LIMIT_REGISTRATION_MAX`, `RATE_LIMIT_REGISTRATION_WINDOW_MS`) |
| OTP | `/activate-user`, `/resend-activation-otp` | 5 / 15 min (`RATE_LIMIT_OTP_MAX`, `RATE_LIMIT_OTP_WINDOW_MS`) |
| Password reset | `/forgot-password`, `/reset-password` | 5 / hour (`RATE_LIMIT_PASSWORD_RESET_MAX`, `RATE_LIMIT_PASSWORD_RESET_WINDOW_MS`) |
| Refresh | `/refreshtoken` | 30 / 15 min (`RATE_LIMIT_REFRESH_MAX`, `RATE_LIMIT_REFRESH_WINDOW_MS`) |
| VdoCipher | `/getVdoCipherOTP`, `/resolve-video-url` | 10 / min (`RATE_LIMIT_VIDEO_MAX`, `RATE_LIMIT_VIDEO_WINDOW_MS`) |
| Payment initiation | Khalti initiation and manual payment submission routes | 10 / 15 min (`RATE_LIMIT_PAYMENT_INIT_MAX`, `RATE_LIMIT_PAYMENT_WINDOW_MS`) |
| Payment verification | Order/subscription creation that verifies provider payment and manual payment submission | 20 / 15 min (`RATE_LIMIT_PAYMENT_VERIFY_MAX`, `RATE_LIMIT_PAYMENT_WINDOW_MS`) |
| Uploads | Course, video, avatar, quiz, and subject file uploads | 10 / 15 min (`RATE_LIMIT_UPLOAD_MAX`, `RATE_LIMIT_UPLOAD_WINDOW_MS`) |
| Quiz submissions | Starting and submitting attempts | 30 / 15 min (`RATE_LIMIT_QUIZ_SUBMISSION_MAX`, `RATE_LIMIT_QUIZ_WINDOW_MS`) |
| Chat writes | Conversation creation and message sending | 60 / min (`RATE_LIMIT_CHAT_WRITE_MAX`, `RATE_LIMIT_CHAT_WINDOW_MS`) |
| Admin-sensitive operations | Administrative reads/writes and privileged mutations | 30 / min (`RATE_LIMIT_ADMIN_MAX`, `RATE_LIMIT_ADMIN_WINDOW_MS`) |

Legacy `RATE_LIMIT_STRICT_MAX` and `RATE_LIMIT_STRICT_WINDOW_MS` remain as
fallback defaults for login and sensitive actions if endpoint-specific
settings are omitted. New deployments should configure the endpoint-specific
variables.

## Operations

1. Configure a highly available Redis service with authentication, TLS where
   supported, network restrictions, and enough memory for active TTL keys.
2. Ensure every backend instance receives the same `REDIS_URL`,
   `TRUSTED_PROXY_CIDRS`, and `RATE_LIMIT_HASH_SECRET` (or the same access-token
   secret fallback). Leave `TRUSTED_PROXY_CIDRS` empty unless an additional
   direct proxy is part of the verified topology.
3. Tune the environment variables based on observed legitimate traffic.
   Changes take effect at process start; restart instances consistently.
4. Alert on limiter Redis errors and HTTP `503` responses. Do not resolve an
   outage by silently switching to in-memory counters or disabling a limiter.
5. Monitor `429` responses and tune limits to avoid blocking legitimate
   bursts. Redis keys contain only namespaced opaque identifiers and expire
   through TTL.
6. Validate verified client IP behavior through Cloudflare and directly at the
   origin before relying on IP limits. Do not trust a client-supplied
   forwarding header unless it is maintained by a configured trusted proxy.

## Automated verification

Run the backend tests with `npm test -- --runTestsByPath tests/rateLimit.test.ts`.
The rate-limit integration tests use a temporary local Redis server and cover
shared counters across limiter instances, `429`/`Retry-After`, TTL expiration,
and fail-closed Redis outage behavior. They are skipped when the
`redis-server` executable is unavailable.
