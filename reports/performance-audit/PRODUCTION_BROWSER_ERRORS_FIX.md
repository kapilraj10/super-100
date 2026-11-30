# Production Browser Errors: Findings and Fixes

**Review date:** 2026-12-01  
**Scope:** Frontend CSP, Next.js image optimization, `/api/v1/me` authentication,
password autocomplete, and the reported `prepare` / `timed` / `live` warnings.

## Findings and changes

### 1. Content Security Policy

The public frontend response had one CSP header, matching the route-wide header
declared in `client/next.config.js`. The API separately returns Helmet's
restrictive API CSP. No duplicate CSP header was observed on either public
response. Cloudflare is the public edge and injects its Web Analytics beacon
into the frontend, but that exact script origin was missing from `script-src`.

The frontend policy now allows `https://static.cloudflareinsights.com` in
`script-src` and `https://cloudflareinsights.com` in `connect-src`. The existing
`script-src` fallback already covers script elements, so no separate
`script-src-elem` directive was added. The Sampanna Drive host was added to
`img-src`.

The existing scheme-wide `https:` source in `media-src` was also removed. The
directive now names the configured Drive/media hosts, VdoCipher, Zoom, and the
existing CloudFront media CDN explicitly. Existing Zoom, YouTube, VdoCipher,
Khalti, WebSocket, Cloudinary, Google profile-image, and Drive directives were
retained. HSTS remains opt-in.

### 2. Next.js remote images

`client/next.config.js` used the legacy `images.domains` list. It already
included `drive-api.kapilrajkc.com.np` but not
`apisampannadrive.sampannatech.online`. It now uses HTTPS-only
`remotePatterns`, retaining Cloudinary, randomuser.me, and Google profile
images. The known Drive image path is restricted to `/files/images/**`; the
Sampanna host is exact-host-only, with its path left open because the reported
URL did not include a usable path.

The reported Drive image's origin did not resolve during this review
(`ERR_NAME_NOT_RESOLVED` in the browser), and the corresponding public
`/_next/image` request returned HTTP 500. The frontend already had a local
fallback in `SafeImage`; the review-card avatar was the remaining external
`next/image` use without that fallback and now uses `SafeImage` too. This
prevents a broken external image from leaving a broken image in those
components, but it cannot repair the Drive service's DNS or suppress the
failed network request. The Drive host must resolve and return a valid image
before the image itself can be verified.

An unapproved image hostname was rejected by the locally built Next.js
optimizer with HTTP 400. The reported original image could not be checked for
redirects or `Content-Type` because its hostname did not resolve.

### 3. `/api/v1/me` authentication

The production `/api/v1/me` request made without a session returned HTTP 401.
That is expected: the endpoint is authenticated, and the request had no
access/refresh cookies or Bearer token. The unauthenticated response must not
be changed to bypass authentication.

Code inspection confirmed HS256 signature, expiry, issuer (`super100`),
audience (`super100-api`), required claims, and Redis-owned session validation.
Web auth cookies remain HttpOnly, Secure in production, and SameSite=None;
credentialed CORS remains origin-restricted, and CSRF protection remains in
place for cookie-authenticated writes. An expired web access cookie is
refreshed once through the existing refresh-token rotation path; the frontend
does not retry 401s in an unbounded loop.

Regression tests now verify that wrong issuer/audience tokens are rejected,
valid sessions can access `/me`, and an expired access cookie with a valid
refresh cookie is rotated before `/me` succeeds. No production credentials or
session tokens were used. A real authenticated production session was not
available for testing.

### 4. Password autocomplete

Login and reset forms now use the appropriate `username`,
`current-password`, and `new-password` autocomplete values. Registration and
subject-admin account creation identify name/email/new-password fields without
changing form validation or submission behavior.

### 5. `prepare`, `timed`, and `live` configuration warnings

These warnings were not reproduced in the live browser review and no matching
editor configuration keys or editor dependency were found in the repository.
The live page's viewport metadata is valid:
`width=device-width, initial-scale=1`. No speculative editor/library changes
were made. If these warnings persist after deployment, capture the page URL
and the script or element shown in the browser console to identify their
actual source.

## Files changed

- `client/next.config.js` — restrictive CSP additions and HTTPS image patterns.
- `client/app/components/Review/ReviewCard.tsx` — external avatar fallback.
- `client/app/components/Auth/Login.tsx`
- `client/app/components/Auth/SignUp.tsx`
- `client/app/components/Auth/ForgotPassword.tsx`
- `client/app/reset-password/ResetPassword.tsx`
- `client/app/components/Admin/Subjects/SubjectAdmins.tsx`
- `backend/tests/proxyCsrfHeaders.test.ts` — CSP and remote-pattern assertions.
- `backend/tests/securityFixes.test.ts` — issuer/audience and cookie-refresh tests.
- `reports/performance-audit/SECURITY_HEADERS.md` — documents the explicit
  media-source allowlist.

## Verification

| Check | Result |
|---|---|
| Backend TypeScript build (`cd backend && npm run build`) | Passed |
| Backend tests (`cd backend && npm test -- --runInBand`) | Passed: 8 suites, 87 tests |
| Next.js production build (`cd client && npm run build`) | Passed |
| Targeted frontend ESLint | Passed with 0 errors; 2 existing hook-dependency warnings in Login and SignUp |
| Local production-server CSP check | Passed: one CSP header; expected Cloudflare and Sampanna sources present |
| Local viewport metadata | Passed: `width=device-width, initial-scale=1` |
| Unapproved image-host check | Passed: Next.js optimizer returned HTTP 400 |
| Public production browser before deployment | Cloudflare beacon was CSP-blocked; Drive image origin failed DNS; anonymous `/me` returned expected 401 |
| `prepare` / `timed` / `live` warnings | Not reproduced; no source found |

The Next.js build also reports existing optional-`sharp`, outdated Browserslist,
React hook-dependency, and client-rendering warnings. These were not introduced
by this change. The production browser was not re-tested with the new policy:
the changes have not been deployed.

## Remaining manual checks

1. On the production VPS, verify that `drive-api.kapilrajkc.com.np` resolves
   from the Next.js container, has a valid HTTPS certificate, and returns the
   actual image with an image `Content-Type` and no redirect to an unapproved
   host. Fix its DNS/origin service separately if those checks fail.
2. Confirm that existing direct-video links use the explicit `media-src`
   hosts. If a legitimate link uses another provider, add that exact HTTPS
   host after verification; do not restore scheme-wide `https:`.
3. After deployment, test an authenticated browser session, expired-cookie
   refresh, Drive and Sampanna images, Cloudflare Insights, Zoom meetings,
   YouTube playback, and direct-video playback.
4. Re-check the public frontend and API responses for a single CSP header
   each. If Cloudflare Response Header Transform Rules set another CSP, remove
   the duplicate there rather than weakening the application policy.
5. The reported editor warnings remain unverified; collect their source URL
   and stack/element details if they still appear.

No production `.env`, secrets, credentials, data, or Cloudflare settings were
changed. No deployment or migration was performed.

## Deployment

The repository's `.github/workflows/deploy.yml` only deploys the `development`
ref and requires explicit production confirmation. Merge this change to
`development` through the normal review process, then, after owner approval,
dispatch the existing workflow:

```sh
gh workflow run deploy.yml --ref development -f confirm_production=true
gh run list --workflow deploy.yml --limit 5
```

The workflow builds immutable image digests, pulls those exact images on the
configured self-hosted server, and waits for backend/client health checks. It
does not require a database migration or production environment-secret
change. Do not run these commands from the `security` branch; the workflow will
reject that ref.

After the workflow reports success, verify:

```sh
curl --fail --silent --show-error https://api.super100.online/health/ready
curl --silent --show-error --dump-header - --output /dev/null https://super100.online/
```

Inspect the frontend response for exactly one restrictive CSP containing the
Cloudflare Insights script/connect sources and the required image host. Test
`/api/v1/me` both signed out (401 expected) and with an authorized browser
session.

## Rollback

Before deploying, record the currently running immutable image references:

```sh
docker inspect --format '{{.Config.Image}}' elearning-backend
docker inspect --format '{{.Config.Image}}' elearning-client
```

If health checks or browser smoke tests fail, restore those previously
recorded image digests from the production Compose directory. Do not edit or
replace its `.env` files:

```sh
cd /home/kapil/apps/Elearning
export BACKEND_IMAGE='ghcr.io/kapilraj10/super100-backend@sha256:<known-good-backend-digest>'
export CLIENT_IMAGE='ghcr.io/kapilraj10/super100-client@sha256:<known-good-client-digest>'
docker compose pull
docker compose up -d --no-build --remove-orphans
docker compose ps
```

Then repeat the readiness and frontend-header checks. This rollback only
restores application images; no database rollback is needed because this
change has no database migration.
