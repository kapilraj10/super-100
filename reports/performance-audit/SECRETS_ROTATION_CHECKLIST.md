# Secrets Rotation Checklist

## Audit result

No credential values were printed or copied into this report. Historical
environment-file contents were scanned for variable names only; the working
tree scan reported paths and ignore status only.

| Finding | Evidence | Action |
|---|---|---|
| Environment files were present in Git history | `backend/.env` and `client/.env` were touched in commits `e484924`, `3a6e08d`, `a22d047`, and `2300e50` | Treat every real credential in those versions as exposed. Rotate any value that is live now, was reused, or can still access a service. |
| Local environment and backup files remain | Ignored files include `backend/.env`, `backend/.env.backup`, `backend/.env.before-zoom-update`, `client/.env`, and `super100/.env` | Keep them local; protect and back them up before any intentional edits. Do not copy their values into issues, logs, or this repository. |
| Android debug keystores were tracked historically | `android/app/debug.keystore`, `Mobile-App/android/app/debug.keystore`, and `super100/android/app/debug.keystore` appear in Git history | Determine whether any was used to sign a release. Debug keys are not automatically production signing keys; if a historical key signed a release, plan the platform-appropriate signing-key response before making changes. |
| No current tracked secret-file paths were found | The current index contains only `.env.example` files among the audited filename patterns | Continue to exclude environment files, private keys, backups, and service-account files from both Git and Docker build contexts. |
| No Cloudflare credential value or Firebase service-account file was found in the scanned Git paths | The current backend environment example declares R2 credential variable names but leaves their values empty; no production/deployment stores were inspected | Verify Cloudflare and Firebase provider consoles and all deployment stores before concluding those credentials were never exposed. |

Ignored local environment files also declare media API, Zoom OAuth/SDK, and
GitHub/Google OAuth credential variables. Their local presence is not evidence
that these values were committed; check access controls and provider/deployment
history, and rotate any that were shared, exposed, or reused.

### Credential rotation priority

The historical environment-file variable names included the following
credential-bearing categories. The scan does not prove that any specific value
was valid, live, or used in production; **rotate the current/live or reused
value in each category as soon as its owner confirms it is active**:

- Database access: `DB_URL`.
- JWT and application signing: `ACCESS_TOKEN`, `REFRESH_TOKEN`, `ACTIVATION_SECRET`, and `SECRET`.
- Redis access: `REDIS_URL`.
- Payment provider: `KHALTI_SECRET_KEY`.
- Video provider: `VDOCIPHER_API_SECRET`.
- SMTP: `SMTP_PASSWORD`.
- Media/cloud storage: `CLOUD_SECRET_KEY`, `CLOUD_API_KEY`, and
  `MEDIA_API_KEY`.
- Cloudflare R2: `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. These are
  required for the new backend storage configuration; keep them only in
  backend environment/deployment secrets.
- Zoom: `ZOOM_CLIENT_SECRET` and `ZOOM_SDK_SECRET`.
- OAuth: `GITHUB_CLIENT_SECRET` and `GOOGLE_CLIENT_SECRET`.

The history also contained names such as client IDs, URLs, ports, and public
client configuration. Those names alone are not credentials; do not rotate
them solely because they appeared in an environment file. Recheck all current
deployment variables, including any credentials added after the scanned
history, and verify provider-side audit logs.

## Safe rotation procedure

For each active credential:

1. Assign an owner and identify every environment, service, and application
   instance that uses it. Check the provider console and deployment platform;
   do not infer production use from a local file.
2. Create a protected backup of the current deployment configuration before
   changing it. Keep the backup outside Git and restrict its access. Never
   overwrite a production `.env` without that backup.
3. Generate or issue the replacement through the provider's approved process.
   Store it only in the approved secret manager or deployment configuration.
   Do not paste it into chat, terminal output, logs, tickets, or source code.
4. Update the secret store and roll out the dependent service in a controlled
   window. Validate health checks and the relevant authenticated operation
   without logging request headers or credential values.
5. Confirm all old application instances have stopped using the old value.
   Revoke the old credential only after the replacement is verified and the
   service owner approves revocation. Never revoke live production credentials
   automatically.
6. Review provider access/audit logs and application logs for unexpected use.
   Record the rotation date, owner, affected environments, and verification
   result without recording the credential itself.
7. For JWT secrets, account for token invalidation: rotating access/refresh
   signing secrets invalidates outstanding tokens and may require users to
   sign in again. Roll the change consistently across all workers.
8. For database, Redis, SMTP, Khalti, VdoCipher, media, and OAuth credentials,
   verify the new credential with a least-privilege, non-production check
   first when the provider supports it.

## Git and image follow-up

- `.gitignore`, `.dockerignore`, `backend/.dockerignore`, and
  `client/.dockerignore` now exclude environment files, backups, private-key
  formats, and common Firebase service-account filenames.
- Removing a secret from Git history does **not** replace credential rotation.
  A clone, fork, cache, artifact, or log may retain the old value.
- Do not rewrite shared Git history or force-push without explicit approval.
  If history cleanup is later approved, coordinate the rewrite and have
  collaborators re-clone or safely synchronize; rotate credentials first.
- Keep non-secret templates such as `.env.example` free of real values. Re-run
  a secret scanner against the working tree, all reachable branches/tags, and
  release artifacts before publishing.

## Rotation status

No credentials were rotated or revoked during this audit. No production
configuration was modified, no history was rewritten, and no deployment was
performed. Provider-console verification and credential-owner confirmation
remain necessary to determine which exposed values are currently active.
