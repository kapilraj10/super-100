# Cloudflare Analytics Integration

The application records Cloudflare-derived request metadata only when the
immediate TCP peer is within the Cloudflare IPv4/IPv6 ranges configured in
`backend/utils/proxySecurity.ts`. A client connecting directly to the origin
cannot make `CF-IPCountry` or `CF-Ray` trustworthy merely by sending those
headers. Verified client IP resolution continues to use the established proxy
policy.

For trusted Cloudflare-origin requests, the traffic collector stores:

- `CF-IPCountry` only when it is a valid two-letter country code.
- `CF-Ray` only when it matches the bounded alphanumeric/hyphen format.

Country is `Unknown` for other peers or invalid/missing metadata. City,
province, district, and ASN are always `Unknown`; they are not inferred from
the IP and no external geolocation service is called.

Cloudflare WAF or edge blocks that never reach this origin are not represented
in `TrafficLog` or `SecurityEvent`. Adding Cloudflare API analytics requires
separately approved credentials, scopes, retention, and API integration; it is
not part of this implementation. Keep the Cloudflare CIDR list aligned with
Cloudflare's official published ranges and review proxy configuration whenever
the deployment topology changes.
