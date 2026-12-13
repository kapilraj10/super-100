# Super100 production client IP audit

**Two distinct visitor addresses observed by Cloudflare drew down what appears to be one production API quota.** The two addresses belonged to the IPv4 and IPv6 paths of one dual-stack test client. The result was repeatable on a single endpoint and also appeared across `/me` and `/cee-rankers`. It establishes strong evidence of shared quota accounting for these addresses. The exact bucket key, the hop that grouped the addresses, and the number of users affected remain unverified.

The operator confirmed that Nginx forwards to Express running directly under PM2. Follow the [PM2 production verification runbook](PRODUCTION_PROXY_IP_VERIFICATION.md) for host evidence and release planning.

## Masked production observations

All client and infrastructure addresses are withheld. `V4` and `V6` identify the two visitor addresses reported by Cloudflare's edge trace. `CF-EDGE` and `NGINX` in the test table are synthetic peer labels. Ray IDs identify requests for log correlation and contain no displayed IP address.

| Layer | Address or value observed | Evidence |
| --- | --- | --- |
| Client → Cloudflare over IPv4 | `V4`, IPv4 | Public edge trace, Ray `a6964ed77dc489ce-KTM`. |
| Client → Cloudflare over IPv6 | `V6`, IPv6 | Public edge trace, Ray `a6964ed7ce0f89ce-KTM`. |
| Cloudflare → origin | Origin-facing `CF-Connecting-IP` and `X-Forwarded-For` unobserved | Cloudflare handled both public paths. Edge trace does not show the origin request headers or prove which origin service received them. |
| Nginx, Cloudflare-facing side | Peer, restored address and effective trust rules unobserved | No Nginx configuration is tracked in the repository. Production SSH rejected access. |
| Nginx → Express | Upstream socket peer and outbound headers unobserved | No matching origin records or effective vhost were available. |
| Express | Runtime `req.ip`, `req.ips`, and `req.verifiedClientIp` unobserved | Release source defines the expected values and the local tests below verify them using synthetic peers. |
| API limiter | One apparent quota across `V4` and `V6` | Consecutive decreases with the same reset countdown. The actual IP used in the key or any intermediate limiter's key is unobserved. |

First pass started at `2026-12-13 16:22:30 UTC`. Both endpoints reported limit `1000` and `CF-Cache-Status: DYNAMIC`.

| Address label | Request | Status | Remaining | Reset in seconds | Ray ID |
| --- | --- | ---: | ---: | ---: | --- |
| `V4` | `/api/v1/me` | 401 | 966 | 841 | `a6964ed80a72ca11-KTM` |
| `V6` | `/api/v1/me` | 401 | 965 | 841 | `a6964edd2e4bece6-KTM` |
| `V4` | `/api/v1/cee-rankers` | 200 | 963 | 840 | `a6964edf184bece6-KTM` |
| `V6` | `/api/v1/cee-rankers` | 200 | 962 | 840 | `a6964ee0f8a986dd-KTM` |

The second pass alternated IPv4 and IPv6 on `/api/v1/cee-rankers` only. All four responses were `200` and `DYNAMIC`.

| Address label | Remaining | Reset in seconds | Ray ID |
| --- | ---: | ---: | --- |
| `V4` | 946 | 777 | `a69650691e287f57-KTM` |
| `V6` | 945 | 777 | `a696506b4cdf86dd-KTM` |
| `V4` | 944 | 777 | `a696506d2c90ca11-KTM` |
| `V6` | 943 | 776 | `a696506f29d37f57-KTM` |

These were ordinary read requests without authentication or custom forwarding headers. No probe returned 429. A shared quota across these two edge-observed addresses cannot be explained by both requests presenting the same visitor IP at the edge. Results from separate users and networks would establish how widely the grouping occurs.

## Trust checks by hop

1. **Cloudflare `CF-Connecting-IP`.** Cloudflare ordinarily sets this to the visitor address. Check the API hostname's Worker routes, visitor-IP header transforms and Pseudo IPv4 setting. Pseudo IPv4 overwrite replaces the usual IPv6 value in `CF-Connecting-IP` and `X-Forwarded-For`. Confirm the origin connection is authenticated for this zone. Published Cloudflare ranges are shared across zones. For direct HTTPS ingress, Cloudflare recommends zone- or hostname-specific Authenticated Origin Pulls with a dedicated client certificate. A private Tunnel is another way to authenticate and isolate the origin path. [Cloudflare HTTP headers and origin trust](https://developers.cloudflare.com/fundamentals/reference/http-headers/#trust-visitor-ip-headers)
2. **Cloudflare `X-Forwarded-For`.** Cloudflare can append to an existing chain, so a pre-existing leftmost value may be client supplied. For a direct Cloudflare → Nginx path, Nginx should restore the visitor from `CF-Connecting-IP` only when its peer is in the verified Cloudflare ranges and the origin connection is authenticated. The operator-controlled upstream hop can then overwrite `X-Forwarded-For` with the validated visitor address. Forwarding an arbitrary chain unchanged leaves its safety dependent on every subsequent parser. [Cloudflare X-Forwarded-For](https://developers.cloudflare.com/fundamentals/reference/http-headers/#x-forwarded-for)
3. **Nginx Real IP.** Audit the effective API vhost for `real_ip_header`, `set_real_ip_from`, `real_ip_recursive`, and the matched `location`'s `proxy_set_header` directives. For direct ingress the expected `real_ip_header` is `CF-Connecting-IP`, with both families of the published Cloudflare CIDRs in `set_real_ip_from`. Compare `$realip_remote_addr` for the original peer and `$remote_addr` after restoration. A local Tunnel connector changes the immediate peer. Cloudflare's public CIDRs alone will not match a loopback or private connector. Verify the actual private ingress boundary before relying on it. [Nginx Real IP module](https://nginx.org/en/docs/http/ngx_http_realip_module.html) · [Cloudflare IP ranges](https://www.cloudflare.com/ips/)
4. **Express.** Current GitHub `development` at `575f2bb` and its audited `security` baseline have `app.set("trust proxy", false)`. Express therefore reports the socket peer in `req.ip` and an empty `req.ips`. `verifiedClientIpMiddleware` separately sets `req.verifiedClientIp`. The resolver trusts `CF-Connecting-IP` only for a socket peer in a built-in Cloudflare CIDR. A non-Cloudflare peer must match `TRUSTED_PROXY_CIDRS` before the resolver walks `X-Forwarded-For` from right to left. The example configuration leaves that list empty. The source list matches all 15 public IPv4 and 7 public IPv6 ranges supplied by Cloudflare, with no extra or missing entries. [Express behind proxies](https://expressjs.com/en/guide/behind-proxies/) · [IPv4 list](https://www.cloudflare.com/ips-v4) · [IPv6 list](https://www.cloudflare.com/ips-v6)
5. **Limiter and IP controls.** The global Redis limiter keys `/me`, `/cee-rankers`, and most API requests as `ip:<verifiedClientIp>`. A subset of quiz routes can use a signed-user key. Both reported GETs run through the global limiter before authentication. Application IP blocks, login session IP metadata and traffic collection also use the verified address. The traffic collector accepts Cloudflare Ray/country metadata only for a direct Cloudflare socket peer, so a missing Ray in those records cannot by itself establish that traffic skipped Cloudflare.

## Configuration failure modes verified locally

The following local simulations used Express request getters and the actual repository resolver. Twenty tests in the proxy/header and Redis quota suites also passed.

| Synthetic request path | Express `req.ip` | `req.ips` | Verified address used for IP quota |
| --- | --- | --- | --- |
| Direct `CF-EDGE` with valid `CF-Connecting-IP` | `CF-EDGE` | `[]` | `VISITOR` |
| Direct `CF-EDGE` without `CF-Connecting-IP`, with visitor in `X-Forwarded-For` | `CF-EDGE` | `[]` | `CF-EDGE` |
| `NGINX` absent from `TRUSTED_PROXY_CIDRS`, with both visitor headers | `NGINX` | `[]` | `NGINX` |
| Explicitly trusted `NGINX` with canonical visitor `X-Forwarded-For` | `NGINX` | `[]` | `VISITOR` |
| Explicitly trusted `NGINX` forwarding `CF-Connecting-IP` only | `NGINX` | `[]` | `NGINX` |
| Direct untrusted peer with client-supplied forwarding headers | `UNTRUSTED-PEER` | `[]` | `UNTRUSTED-PEER` |

The strongest configuration candidates are an unlisted final proxy, a listed final proxy that fails to forward the validated visitor in `X-Forwarded-For`, and a Cloudflare peer whose `CF-Connecting-IP` was removed or invalid. Each collapses multiple visitor addresses to the last usable peer. Applying Nginx Real IP alone would fix Nginx's `$remote_addr`, with Express still depending on the header and trust contract at the next hop. `trust proxy = false` functions as intended in the checked code. Turning it on globally would expose generic Express IP handling to unvalidated forwarded values and would not repair the separate limiter resolver.

Verify that the actual Express listener managed by PM2 and the production firewall prevent direct access before trusting an upstream-provided header. The local application proof covers an untrusted socket peer. Production origin authentication, direct-origin reachability, and zone-specific header transforms remain open.

## Evidence needed to name the production setting at fault

Correlate one IPv4 and one IPv6 Ray from the tables with the same request at the origin. Export only the following fields, using consistent labels or keyed hashes in place of addresses.

- Cloudflare trace or logs with visitor and origin path, the API hostname's Worker and transform settings, and direct HTTPS versus Tunnel routing.
- Effective Nginx API configuration from `nginx -T`, limited to the matching virtual host, relevant includes, Real IP directives, upstream forwarding rules and any `limit_req` key. For each Ray collect the original peer, restored `$remote_addr`, incoming header chain, outbound address used in forwarding, and upstream status.
- PM2 app name and execution mode, running Express script and build revision, effective `TRUSTED_PROXY_CIDRS`, socket peer, trust decision, `req.ip`, `req.ips`, `req.verifiedClientIp`, and limiter key scope and masked identity for each Ray. Confirm whether the two requests share the same resolved address and Redis bucket. An origin log showing two distinct verified addresses with separate buckets would shift attribution to another layer.

This audit made no production configuration, deployment, logging or rate-limit changes.
