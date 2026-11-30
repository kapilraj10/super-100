# Traffic Analytics & Security Console

## Overview

The console is available to Super Admins at `/admin/traffic`. Its API is under
`/api/v1/admin/traffic`; every route requires a verified session, the existing
`admin` role, the additional Super Admin permission check, and the shared Redis
admin-sensitive rate limiter.

The application collects API request metadata after verified client-IP
extraction. Collection runs on the response `finish` event and does not delay a
response. It skips `OPTIONS` and non-API paths. It does not store request or
response bodies, query strings, cookies, authorization tokens, or arbitrary
headers. Long and opaque URL path segments are normalized before persistence.

## Data and capabilities

- `TrafficLog` stores verified IP, normalized API path, method, status,
  duration, user ID when authenticated, and trusted Cloudflare country/Ray
  metadata when the TCP peer belongs to a configured Cloudflare range.
- `IPReputation` stores request/failure counts and bounded risk reasons.
- `SecurityEvent` records deduplicated login, authorization, rate-limit,
  payment/video denial, and suspicious-activity signals.
- `IPBlock` stores persistent administrator block records. Redis provides
  shared, TTL-aware enforcement across Node.js workers.
- `AdminSecurityAudit` records block and unblock actions and is not TTL-deleted.

Available API operations:

- `GET /overview` — totals, Nepal-time daily series, country/path/status
  breakdowns (up to 90 days).
- `GET /ips` and `GET /ips/:ip` — paginated IP activity and recent requests.
- `GET /events` — paginated security events.
- `GET /blocks`, `POST /blocks`, `DELETE /blocks/:id` — active block
  management.
- `GET /audit` — paginated administrative block history.

All list endpoints use bounded pagination. CIDR input is canonicalized and
validated server-side; administrative actions are never authorized by the UI
alone.

## Configuration

Optional values and defaults are listed in `backend/.env.example`:

- `TRAFFIC_LOG_RETENTION_DAYS=30`
- `SECURITY_EVENT_RETENTION_DAYS=180`
- `IP_REPUTATION_RETENTION_DAYS=90`
- `TRAFFIC_RISK_WINDOW_SECONDS=900`
- `TRAFFIC_SUSPICIOUS_REQUEST_THRESHOLD=300`
- `TRAFFIC_FAILED_LOGIN_THRESHOLD=10`
- `TRAFFIC_SECURITY_RESPONSE_THRESHOLD=30`

`RATE_LIMIT_HASH_SECRET` is used for Redis traffic/rate-limit identifiers; the
existing `ACCESS_TOKEN` is the fallback. Configure a dedicated high-entropy
secret in production. Secrets are not included in this repository.

## Operations and rollout

No separate data migration script is needed. The Mongoose models declare the
query and TTL indexes, including the partial unique index for active CIDRs.
Before rollout, verify those indexes exist in each production database and
allow the normal index build to complete. Existing databases should be backed
up before applying schema/index changes.

On the first API request after worker startup or Redis reconnection, active
MongoDB IP blocks are loaded into Redis. If MongoDB or Redis is unavailable,
the block-protection middleware returns `503` rather than silently allowing a
request through. Health/readiness paths outside `/api/v1` remain unaffected.

The console is not deployed by this change. Deploy only through the
repository's approved release process after reviewing environment values,
MongoDB index impact, Redis availability, backup/rollback procedures, and the
remaining limitations in the accompanying documents.

## Limitations

City, province, district, and ASN remain `Unknown`: they are not inferred from
IP addresses and no per-request external geolocation lookup is made. Cloudflare
WAF events blocked before reaching the origin are not visible in local request
logs. The console records application-level blocks only.
