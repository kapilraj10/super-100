# CSRF Protection

## Authentication model

The browser client authenticates with `HttpOnly` access and refresh cookies and
uses credentialed API requests. The mobile client uses Bearer tokens and does
not rely on browser cookies. Browser authentication is therefore CSRF-relevant;
Bearer-only requests are not sent automatically by a browser and do not need
the CSRF token.

In production, authentication cookies remain `Secure`, `HttpOnly`, and
`SameSite=None` because the configured frontend and API are cross-site. The
CSRF cookie is also `HttpOnly`, `Secure`, and `SameSite=None` in production.
It contains a signed, random, short-lived token; the browser reads the token
from the JSON response to `GET /api/v1/csrf-token`, not from the cookie.

## Request validation

For `POST`, `PUT`, `PATCH`, and `DELETE`, the API:

1. Rejects a supplied `Origin`/`Referer` that is malformed or not in the
   configured allowed-origin list.
2. Requires an allowed Origin or Referer when an access or refresh cookie is
   present.
3. Requires the `X-CSRF-Token` header to match the signed CSRF cookie and
   validates its signature and 30-minute expiration for cookie-authenticated
   mutations.

Allowed origins are the current Super100 web origins plus `CLIENT_URL` and
comma-separated `ORIGIN` entries. In production, only HTTPS origins are
accepted. Development localhost origins are excluded in production. CORS
credentials remain enabled only for those configured origins.

Bearer-only mobile writes can omit the CSRF token and browser Origin. If a
Bearer request supplies an Origin, that Origin must still be allowed.

Refresh now uses `POST /api/v1/refreshtoken`; the legacy GET returns 405. The
browser API wrapper automatically obtains and attaches the CSRF header to
mutations. The mobile client was updated to POST with its Bearer refresh token.
Logout remains POST and is subject to both CSRF validation and its existing
origin checks. VdoCipher OTP and direct file uploads also obtain and send the
CSRF token.

For any new browser-side direct `fetch`, Axios, or XHR mutation outside the
shared RTK Query base query, call `getCsrfToken()` from
`client/app/utils/csrf.ts` and send its result as `X-CSRF-Token`. Do not exempt
payments, account changes, uploads, or other sensitive state changes.

## Token behavior and troubleshooting

- The token is refreshed by the frontend before it approaches its 30-minute
  expiration.
- A missing/invalid token or invalid cookie-authenticated Origin returns HTTP
  403 with a specific `CSRF_*` code.
- A CSRF 403 is not automatically retried; the frontend clears its in-memory
  token so the next user action obtains a fresh one. This avoids refresh
  loops.
- Configure a dedicated high-entropy `CSRF_SECRET` in deployment. If absent,
  the API derives the HMAC from `ACCESS_TOKEN`; rotating that secret
  invalidates existing CSRF tokens.
- Ensure the API CORS allow-list and browser `NEXT_PUBLIC_SERVER_URI` are set
  to the real deployment origins.

The backend tests cover token issuance, matching and missing tokens, bad
origins, missing origins for cookie sessions, Bearer-only requests, and token
expiration. Browser integration checks should additionally cover login,
refresh, logout, uploads, VdoCipher playback authorization, and payment
initiation from the deployed site.
