# Cloudflare Proxy and Client-IP Security

## What the application trusts

Express proxy trust is explicitly disabled (`trust proxy = false`). The API
derives its client address from the TCP peer and accepts `CF-Connecting-IP` only
when that peer is inside a Cloudflare network range. Requests from any other
peer use the socket address; their `CF-Connecting-IP` and
`X-Forwarded-For` values cannot change the IP used by Redis rate limits or
login session metadata.

The Cloudflare IPv4 and IPv6 ranges in
[`backend/utils/proxySecurity.ts`](./backend/utils/proxySecurity.ts) were
checked against Cloudflare's official feeds on 2026-11-30:

- https://www.cloudflare.com/ips-v4
- https://www.cloudflare.com/ips-v6

The ranges are compiled into the application rather than downloaded at request
time. This prevents a transient DNS/feed failure or an untrusted response from
changing the proxy trust boundary.

## Deployment topology and origin limitation

The repository contains no reverse-proxy, Cloudflare Tunnel, firewall, or
origin-access configuration. `docker-compose.yml` publishes the backend port,
so the production ingress and whether the origin is reachable outside
Cloudflare cannot be verified from this repository. The application rejects
spoofed forwarding headers from a direct connection, but that is not a
replacement for restricting origin network access.

Before deploying behind Cloudflare, confirm that:

1. Cloudflare is the public ingress and the backend origin is not directly
   reachable from untrusted networks.
2. Any proxy between Cloudflare and Node is explicitly listed in
   `TRUSTED_PROXY_CIDRS`, and that proxy overwrites or safely appends
   `X-Forwarded-For`.
3. Health checks and internal callers either connect directly (their socket IP
   is used) or originate from a deliberately configured proxy CIDR.

`TRUSTED_PROXY_CIDRS` is a comma-separated list of explicit proxy networks.
IPv4 ranges must be `/16` or narrower and IPv6 ranges `/32` or narrower.
`TRUST_PROXY_HOPS` is not used. Do not configure broad address ranges just to
make a proxy appear trusted.

For an explicitly trusted non-Cloudflare proxy, the API walks the
`X-Forwarded-For` chain from the nearest proxy toward the client and stops at
the first untrusted address. Cloudflare peers use the validated
`CF-Connecting-IP` value directly. Invalid Cloudflare client-IP headers fall
back to the Cloudflare socket address.

## Updating Cloudflare ranges

1. Retrieve both feeds from Cloudflare's official HTTPS endpoints above.
2. Review the change and update the corresponding constants in
   `backend/utils/proxySecurity.ts`.
3. Run `npm test -- --runInBand tests/proxyCsrfHeaders.test.ts` and
   `npm run build` from `backend/`.
4. Deploy the application update and verify a request through Cloudflare and a
   direct-origin request using the operational checks below.

Never replace the allow-list with a request-time fetch or trust a client-sent
proxy header as a substitute for checking the socket peer.

## Operational checks

- Through Cloudflare, confirm application logs/rate-limit keys reflect the
  visitor address.
- Send a direct-origin request with forged `CF-Connecting-IP` and
  `X-Forwarded-For`; the application must use the direct socket peer.
- Verify IPv4 and IPv6 ingress independently.
- Confirm internal health checks continue to reach their health endpoint.
- Verify the origin firewall/load balancer blocks untrusted direct traffic.

The first four application behaviors have automated regression coverage. The
origin firewall check requires access to the actual deployment and remains an
operator responsibility.
