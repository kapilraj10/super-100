# HTTP Security Headers

## Backend API

The Express API uses Helmet and sets:

- A restrictive API Content Security Policy (`default-src 'none'`,
  `frame-ancestors 'none'`, and no object embedding).
- `X-Content-Type-Options: nosniff`.
- `Referrer-Policy: strict-origin-when-cross-origin`.
- `X-Frame-Options: DENY`.
- A restrictive API `Permissions-Policy`.
- `Cross-Origin-Resource-Policy: cross-origin` for the cross-origin frontend
  and API integration.
- `Cross-Origin-Opener-Policy: same-origin-allow-popups` for compatibility
  with popup-based payment flows.

## Next.js frontend CSP

[`client/next.config.js`](./client/next.config.js) adds a route-wide policy for
the actual frontend document. It allows:

- VdoCipher's player iframe and HTTPS media.
- YouTube's standard and privacy-enhanced iframe hosts and thumbnails.
- Zoom Meeting SDK script, style, frame, font, WebSocket, and CDN domains.
- The configured API origin and its corresponding WebSocket origin.
- Cloudinary, the configured drive API, Google profile images, and the
  Sampanna drive and existing random-user avatar source.
- Khalti payment form destinations.

Inline scripts/styles are retained for the existing Next.js/Zoom integrations.
Zoom's dynamically generated Blob-backed script elements are allowed by the
dedicated `script-src-elem` directive. Zoom Meeting SDK WebAssembly is allowed
with `wasm-unsafe-eval`; the broader JavaScript `unsafe-eval` is not enabled.
`media-src` allows the configured
drive/media hosts, VdoCipher, Zoom's required media hosts, and the existing
CloudFront media CDN; it does not allow arbitrary HTTPS hosts. Direct video
links must use one of those approved hosts. Add a new exact host only after
confirming that a legitimate video uses it. Zoom's current browser support
guidance documents this WebAssembly CSP requirement:
https://developers.zoom.us/docs/meeting-sdk/web/browser-support/

`Permissions-Policy` on the frontend permits camera and microphone access for
same-origin pages and Zoom meeting frames, and denies geolocation.
`X-Frame-Options: SAMEORIGIN` and CSP `frame-ancestors 'self'` protect the
frontend from unrelated framing. The VdoCipher/YouTube/Zoom embeds are child
frames and are governed separately by `frame-src`.

The CSP has automated checks for the currently required integration domains.
Actual playback, live meetings, direct uploads, and Khalti redirects should
still be smoke-tested in the deployed browser environment; external providers
can change their host requirements.

## HSTS deployment gate

HSTS is disabled by default on both API and frontend because the repository
does not prove that every public route and subdomain is permanently HTTPS.
Only set `ENABLE_HSTS=true` after verifying HTTPS at the public edge and
confirming that no supported HTTP-only access path is required. The current
policy uses a one-year max age without `includeSubDomains` or `preload`.
Revisit those options separately before any broader HSTS commitment.

## Verification

Automated backend tests check API header values and confirm HSTS is absent by
default. They also check the frontend CSP's external integration allowances
and HSTS opt-in. Test browser integrations and the final public HTTPS response
after deployment.
