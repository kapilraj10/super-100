# IP Blocking Security

## Enforcement

IP/CIDR blocks are stored in MongoDB and indexed in shared Redis, so they apply
across clustered Node.js workers. Redis keys contain HMAC-derived network
identifiers, not raw addresses. The prefix index is limited to valid prefix
lengths and Redis TTL matches an optional block expiry. Active records are
reloaded from MongoDB at startup/reconnect before API traffic passes through
block enforcement.

When the IP block registry cannot be loaded or queried, API requests fail
closed with `503`; health paths outside `/api/v1` are not subject to this
middleware. A matching block returns a safe `403` and the response is included
in traffic logs.

## Guardrails

- Blocks must be public unicast networks: IPv4 `/16` or narrower, IPv6 `/48`
  or narrower.
- Private, loopback, link-local, multicast, documentation, reserved, shared
  carrier-grade NAT, Cloudflare, and configured trusted-proxy ranges are
  rejected.
- IPv4-mapped IPv6 inputs are rejected.
- The current verified management IP cannot be blocked, including by a
  containing CIDR.
- The active CIDR partial unique index prevents duplicate active records.
- Admin actions require an authenticated Super Admin and the shared admin
  rate limiter; ordinary subject admins are denied.
- Block/unblock history stores admin ID, verified client IP, CIDR, reason, and
  time. Audit records are intentionally retained without a TTL.

## Safe operations

Use `/admin/traffic` to block only a known public IP or a narrowly scoped public
CIDR. Provide a clear reason and prefer a bounded expiry. Verify the current
verified management IP and check the target range carefully before submitting.
Unblock immediately if legitimate users or a proxy are affected.

Before enabling in production, verify `TRUSTED_PROXY_CIDRS` and the Cloudflare
range configuration, confirm the active unique index, test Redis reconnect
behavior, and ensure the operator has an out-of-band management path. Do not
block Cloudflare/proxy ranges or broad networks.

The implementation protects the operator's current IP, not every possible
administrator's remote address. Coordinate broad-impact actions with all
operators and maintain the normal infrastructure recovery path.
