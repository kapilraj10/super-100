# Super100 production proxy IP verification

**Production path confirmed by the operator:** Mobile App → Cloudflare Proxy → Nginx → Express managed by PM2 → Redis. PM2 manages Node processes. The actual Express listener and Nginx socket peer still need to be measured.

The exact production fault remains unconfirmed. Origin SSH previously rejected authentication. The public quota observations and 24 focused local tests remain valid. The PM2 entry point and running revision have yet to be matched to the audited source.

## Start here

On the production host, use the account that already owns the active Super100 PM2 daemon and its usual PM2 home. Run this single command:

```bash
pm2 status
```

Share only the Super100 backend row or rows. Include the app name and ID, mode, status, uptime, and restart count. Mask any sensitive names. If the PM2 account is uncertain or the expected daemon is unavailable, report that before invoking PM2 from another account. The next diagnostic depends on this result. [PM2 process management](https://pm2.keymetrics.io/docs/usage/process-management/)

## Evidence to collect in order

Provide one diagnostic command at a time. Keep raw logs and configurations on the host. Share only the requested fields with consistent IP labels or keyed hashes. Keep environment dumps, credentials, request bodies, and Redis connection strings out of the export.

| Step | Evidence |
| --- | --- |
| 1. PM2 status | Identify the backend entry, instance count, fork or cluster mode, uptime, and restart count. Use logs to determine when and why processes restarted. |
| 2. PM2 process details | Identify the running script, working directory, interpreter, PM2 log paths, and launch mode. Determine whether PM2 manages a Node primary that forks its own workers. The repository server can respawn child workers without increasing the PM2 restart count. |
| 3. PM2 output and error logs | Read a bounded snapshot for the named backend and check current or rotated logs for the incident window. Compare app output, app errors, PM2 supervisor history and, where relevant, kernel OOM events. Distinguish supervisor restarts, worker exits, Redis errors, and 429s. Keep the interactive monitor out of automated collection. |
| 4. systemd startup, if applicable | Identify the unit for the PM2 owner, service state, activation history, restart policy, and journal timestamps. Verify the unit and shell use the same PM2 home. Keep unit environment and full process arguments on the host. |
| 5. Effective Nginx configuration | Inspect the API vhost from the full `nginx -T` output. Check `real_ip_header`, `set_real_ip_from` for both Cloudflare IP families, `real_ip_recursive`, `proxy_pass`, outbound `proxy_set_header X-Forwarded-For` and `proxy_set_header CF-Connecting-IP`, and any `limit_req` key. Compare `$realip_remote_addr` (original peer), `$remote_addr` (effective address), `$http_cf_connecting_ip`, and `$http_x_forwarded_for`. Inbound and outbound headers can differ. |
| 6. Running Express resolver | Verify the actual script and revision under PM2. Identify the peer reaching `req.socket.remoteAddress` and whether it matches the effective `TRUSTED_PROXY_CIDRS`. Compare the forwarded headers, `req.ip`, `req.ips`, and `req.verifiedClientIp` for the same Rays or fresh matched requests. Inspect only the relevant proxy setting or computed trust result. Shell environment and source defaults cannot establish the live process environment. |
| 7. Redis quota | Record the limiter name, scope, masked identity, and whether both requests use the same key. For fresh ordinary probes, compare exact-key counter and TTL observations without modifying Redis. Current counters cannot reconstruct expired historical requests. |

[PM2 logging](https://pm2.keymetrics.io/docs/usage/log-management/) · [PM2 startup integration](https://pm2.keymetrics.io/docs/usage/startup/) · [Nginx Real IP](https://nginx.org/en/docs/http/ngx_http_realip_module.html)

## Known evidence and root-cause criteria

| Layer | IPv4 request | IPv6 request |
| --- | --- | --- |
| Cloudflare visitor | `V4` (masked, from the IPv4 trace). API Ray `a6964ed80a72ca11-KTM`. | `V6` (masked, from the IPv6 trace). API Ray `a6964edd2e4bece6-KTM`. |
| Nginx restored IP and outgoing headers | Matching origin record required | Matching origin record required |
| Express TCP peer, trust decision and verified IP | Matching origin record required | Matching origin record required |
| Redis bucket | Key unobserved. API reported 966 remaining and 841 seconds to reset. | Key unobserved. API reported 965 remaining and 841 seconds to reset. |

The requests were made around `2026-12-13 16:22:30 UTC` and returned the expected unauthenticated 401 from `/api/v1/me`. A second pass alternating IPv4 and IPv6 on `/api/v1/cee-rankers` reduced one apparent allowance from 946 to 943 with a common reset countdown. These tests used one dual-stack client. The scope across other clients is still unknown. Match on the Ray hex prefix if an origin log stores a different colo suffix. If historical logs lack the necessary fields, capture fresh requests through already enabled telemetry. New production logging requires separate approval. [Original masked audit and Ray IDs](CLOUDFLARE_CLIENT_IP_AUDIT.md)

In the audited code, `trust proxy = false` makes `req.ip` reflect the socket peer and leaves `req.ips` empty. The separate resolver anchors trust on `req.socket.remoteAddress`. A direct Cloudflare peer can supply `CF-Connecting-IP`. An explicitly trusted Nginx peer uses the right-to-left `X-Forwarded-For` chain. An unlisted peer falls back to its socket address. Both reported endpoints use Redis keys shaped as `super100:rate-limit:v1:global:ip:<verifiedClientIp>` in the audited revision. [Express proxy handling](https://expressjs.com/en/guide/behind-proxies/)

| Matched observation | Conclusion |
| --- | --- |
| Distinct Cloudflare visitor headers and the same restored address at Nginx | Inspect the effective Real IP header, trusted CIDRs and inherited directives in the API vhost. |
| Distinct restored addresses and a missing or identical visitor address sent to Express | The outbound Nginx header mapping is the point where visitor identities are lost. |
| Correct visitor addresses reach Express, the common TCP peer is untrusted, and both verified addresses equal that peer | The effective Express resolver trust setting is the point where visitor identities are lost. |
| Distinct verified addresses and application keys | Check upstream rate limits and which PM2 revision actually served the requests. |

## PM2 deployment and rollback record

Complete the executable release procedure after the failing hop is confirmed and production changes are approved. The deployment depends on the app's PM2 mode, startup ownership and installed release path.

- **Record the running release.** Identify the PM2 owner and home, app name and mode, process count, script and working directory, build fingerprint, configuration sources, and startup unit. Save the previous approved code or build and affected Nginx or PM2 environment inputs in restricted storage.
- **Deployment after confirmation.** Stage only the change supported by the matched evidence. Validate the intended trust path with two IPv4 clients, two IPv6 clients, a mixed pair, clients behind one NAT, and spoofed headers from untrusted peers. An Express-side change uses the existing app-scoped PM2 release mechanism and preserves the process mode and startup ownership. An Nginx-only change uses the Nginx release path. Record readiness, PM2 status, error rates and masked quota identities before and after.
- **Rollback after a release.** Restore the previous build and configuration inputs only for the affected layer. Restore the effective PM2 environment if it was part of the change, and use the same app-scoped release mechanism. Verify readiness, process state, error logs, and IP attribution. Leave Redis quotas and sessions intact.

## Validation completed so far

All 24 focused proxy and Redis tests passed locally. The application resolver and a local Redis instance separated two IPv4 clients, two IPv6 clients, and a mixed pair. The same NAT address intentionally shared one key, and IPv4-mapped IPv6 normalized to the same IPv4 key. An untrusted socket peer could not choose its Redis key by supplying spoofed headers. The tests emulate the Nginx peer. The live PM2 and Nginx path remains unverified.
