# Super100 Security Fix Report

Date: 2026-11-30

Scope: H1–H6 in `SECURITY_IMPLEMENTATION_PLAN.md`. No production secrets or data were changed.

| Finding | Status | Implementation and evidence |
|---|---|---|
| H1 — Secure Logout | **Fixed** | JWT logout tokens are signature/claim/expiry verified and matched to their owning Redis session; logout is idempotent, POST-only, and cookie requests require an allowed origin. The legacy GET returns 405. |
| H2 — Secure VdoCipher OTP | **Fixed** | Both playback endpoints require authentication and course/video entitlement checks, retain API credentials server-side, and share a Redis-backed per-user/IP limit of 10 requests per minute. |
| H3 — Activation Token Password | **Fixed** | Activation uses a random opaque token whose SHA-256 hash is the Redis key; passwords are AES-GCM encrypted server-side, the encryption secret is required, OTP digests are keyed, and records expire and are atomically consumed once. The existing `activationToken` response contract is retained. |
| H4 — Refresh Token Rotation | **Fixed** | Refresh tokens carry verified `jti`/family claims; Redis stores only the `jti` hash and rotates it atomically with Lua. Reuse revokes the family, token/cookie/session TTLs share configuration, session registries expire, and client refresh retries are bounded. |
| H5 — Course IDOR | **Fixed** | Course middleware checks enrollment, subject, free-course, and admin/teacher access; handlers scope progress and Q&A to accessible lecture IDs and the authenticated user. Quiz attempts check attempt ownership, and public course cache responses strip paid fields. |
| H6 — Khalti Payment Security | **Fixed** | Server-side Khalti lookup binds `pidx`, purchase order, user, product, amount, and NPR currency; intents expire, unique indexes prevent `pidx`/transaction reuse, and idempotent writes prevent replay grants. A primary-process job rechecks completed payments every 24 hours using Khalti's authenticated lookup API; full and partial refunds are bound to the original intent and revoke only linked course, subject-bundle, or subscription entitlements. Legacy/unattributed access is preserved. |

## Regression coverage

`backend/tests/securityFixes.test.ts` covers forged and cross-site logout, logout idempotency, refresh replay and concurrent rotation, activation confidentiality/expiry/reuse, VdoCipher entitlement and throttling, progress/Q&A/cache/quiz-attempt authorization, and Khalti binding, expiry, status, amount/currency/order checks, idempotency, transaction reuse, refund lookup binding, and course/subject/subscription entitlement reversal.

## Validation

- `cd backend && npm run build` — passed (TypeScript build).
- `cd backend && npm test` — passed: 5 suites, 55 tests.
- `cd client && npm run lint` — passed; existing warnings remain.
- `cd client && npx tsc --noEmit` — passed.
- `cd super100 && npm run lint` — passed.
- `cd super100 && npx tsc --noEmit` — passed.

The backend package does not define a separate lint script. Tests mock Redis and use an in-memory MongoDB; the production Redis Lua operations were not exercised against a live Redis service. Khalti refund lookup is polled every 24 hours (up to 25 due payments per 5-minute scheduler tick); transient errors retry hourly. High-volume backlogs can delay checks beyond 24 hours.

## Deployment notes

- Set `ACTIVATION_SECRET` to a unique deployment secret of at least 32 characters before enabling registration.
- Repository web/mobile logout clients now use POST; external/older clients must migrate from GET.
- MongoDB will create new sparse unique indexes for Khalti transaction identifiers and payment-intent references; verify index creation during deployment.
- H6 refund reconciliation relies on the configured Khalti API credentials and the primary-process scheduler; no refund webhook is assumed.
