# Traffic Data Retention

| Collection | Default retention | Data and notes |
|---|---:|---|
| `TrafficLog` | 30 days | Verified IP, normalized API path, method, status, duration, optional authenticated user ID, limited Cloudflare metadata |
| `SecurityEvent` | 180 days | Deduplicated security event, severity, verified IP, optional user ID, normalized endpoint, status, generic description |
| `IPReputation` | 90 days since last seen | Verified IP, totals, risk score/level, at most 50 recent reason entries |
| `IPBlock` | No automatic expiry | Administrative block history; active enforcement entry can have an explicit Redis TTL |
| `AdminSecurityAudit` | No automatic expiry | Admin ID, verified admin IP, block ID/CIDR, action, reason and timestamp |
| Redis risk counters | 15 minutes by default | HMAC-derived IP key, counter type and threshold window |
| Redis event deduplication | 15 minutes by default | HMAC-derived IP and event/reason identifier |

Configure MongoDB retention through `TRAFFIC_LOG_RETENTION_DAYS`,
`SECURITY_EVENT_RETENTION_DAYS`, and `IP_REPUTATION_RETENTION_DAYS`. Values
must be whole days from 1 through 3650. The reputation TTL is based on
`lastSeen`; other TTL indexes use `createdAt`. MongoDB TTL deletion is
asynchronous and can occur after the exact expiry time.

Request query parameters, bodies, cookies, authorization tokens, and arbitrary
headers are not persisted. Query strings are stripped and opaque URL segments
are normalized. IP addresses and authenticated user IDs remain personal data;
restrict database access, backups, exports, and admin access accordingly.
Database backups may outlive these live-collection TTLs and must follow the
organization's backup retention and deletion policy.

Security-event and admin-audit records are separate. Do not shorten the audit
retention without reviewing compliance and incident-response requirements.
