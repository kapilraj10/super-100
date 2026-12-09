# Traffic Geography and Acquisition Analytics

## Overview

Traffic geography and acquisition reports extend the existing `TrafficLog`, page-view collector, admin traffic routes, and admin traffic page. They do not create a second event writer. Page views and sampled API events enter the existing bounded queue; the collector persists one log record for each accepted event. Geolocation runs in that background persistence path, so it does not delay the API response. Queue concurrency and capacity remain controlled by `TRAFFIC_ANALYTICS_CONCURRENCY` and `TRAFFIC_ANALYTICS_QUEUE_MAX`.

## GeoIP setup

The preferred provider is a locally mounted MaxMind GeoLite2 City or licensed GeoIP2 City MMDB. Obtain and refresh the database under the organization's MaxMind terms, mount it read-only into the backend container, and set `GEOIP_DB_PATH` to that path. `GEOIP_ENABLED=true` enables lookup. The backend does not download a database and does not call a geolocation API for page views. No API key belongs in the repository. The `maxmind` dependency reads country, subdivision/region, and city data. If the file is absent or unreadable, the collector records Unknown values and logs a provider status; missing data is never guessed.

Trusted Cloudflare location headers are accepted only when the socket peer is in the application's Cloudflare CIDR list. A trusted local proxy may be configured with `TRUSTED_PROXY_CIDRS`; the verified-client-IP resolver ignores forwarded headers from all other peers. Cloudflare location headers can supplement missing MMDB values. Private, reserved, malformed, and missing IPs resolve to Unknown/private. City-level results are approximate network geolocation, not a street address or device location.

Relevant environment variables are documented in `backend/.env.example`:

- `GEOIP_ENABLED`, `GEOIP_DB_PATH`
- `GEOIP_CACHE_TTL_MS`, `GEOIP_CACHE_MAX_ENTRIES`
- `TRUSTED_PROXY_CIDRS`
- `TRAFFIC_ANALYTICS_CACHE_TTL_MS`, `TRAFFIC_ANALYTICS_CACHE_MAX_ENTRIES`
- `TRAFFIC_GET_SAMPLE_RATE`, `TRAFFIC_ANALYTICS_CONCURRENCY`, `TRAFFIC_ANALYTICS_QUEUE_MAX`

## Privacy and source handling

Analytics output omits IP addresses, session tokens, cookies, and authentication data. Visitor counts use a keyed HMAC identifier derived from verified network address, user agent, and (for API events) authenticated user ID. Page-view records do not store the raw IP. Existing traffic/security records remain compatible and are not rewritten. Operational security features continue to use their existing IP reputation and block records.

Referrer values are parsed as HTTP(S) URLs and only their normalized host is persisted. UTM fields and landing page paths are length limited; query strings are removed from landing paths. UTM values are rendered as ordinary text and never interpreted as markup. Source aliases normalize common platform names; known search and social hosts map to canonical platforms, unmatched external hosts map to Referral, and no referrer maps to Direct. Internal domains are configured by `TRAFFIC_INTERNAL_DOMAINS`.

## Aggregation and indexes

Country, city, source, campaign, device, page-view, unique visitor, trend, and comparison values are computed with MongoDB aggregation pipelines. City/country lists are sorted and paginated; endpoints cap page size at 100. Date ranges are capped at 90 days. Admin endpoints require an authenticated admin plus super-admin permission and use the existing sensitive-route rate limiter. Dashboard aggregation responses use a bounded in-process TTL cache.

`TrafficLog` declares indexes for `createdAt` (also the existing retention TTL), country/country code and timestamp, city and country code and timestamp, source and timestamp, visitor identifier and timestamp, plus existing event/status/security query indexes. `MONGO_AUTO_INDEX` governs index creation using the existing database startup configuration. No migration deletes or rewrites existing records; legacy rows with missing metadata aggregate as Unknown/Unattributed.

The traffic log's configured retention is `TRAFFIC_LOG_RETENTION_DAYS`; the schema and example default is now 90 days so the full 90-day dashboard range can be queried. An existing deployment environment value still overrides this default, so operators need to set it to at least 90 to retain a full quarter of analytics. Increasing the TTL index duration preserves existing records. Cache TTL defaults to 15 seconds, with a configurable maximum entry count. Geolocation lookups are cached in a bounded LRU-like in-process map with a configurable TTL. Multiple backend instances maintain independent short-lived caches.

## Dashboard

The admin Traffic page includes summary cards, daily page-view/unique-visitor trends, top country and city charts, device/source distribution, paginated country and city reports, country-to-city drill-down, source channels, campaign reports, referral domains, and landing pages. Date controls use `Asia/Kathmandu` consistently and support today, yesterday, trailing 7/30/90 days, and a custom range. Geography tables support country, city, date, device, source/channel, campaign, and text search filters.

## Known limitations

- GeoIP quality depends on the operator installing and refreshing a current City MMDB or on verified Cloudflare metadata being available.
- City names, subdivisions, VPNs, mobile gateways, and corporate egress can be inaccurate; unknown location remains Unknown.
- Successful GET API events are sampled in production by default. Browser page views are submitted through the existing page-view endpoint and are subject to its limiter and bounded queue.
- Unique visitors are privacy-preserving estimates tied to a rotating application secret. Rotating `RATE_LIMIT_HASH_SECRET` changes future identifiers and prevents cross-rotation deduplication.
- The analytics cache is per process and is not a shared Redis cache.
- Existing historical records are not backfilled with acquisition/geography data.
