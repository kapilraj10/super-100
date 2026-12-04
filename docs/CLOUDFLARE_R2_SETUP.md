# Cloudflare R2 media storage

The backend requires Node.js 22.x. The Docker image uses `node:22-alpine`.

## Setup

1. Create a Cloudflare R2 bucket named `super100-media`. Keep **Public
   Development URL** and public bucket access disabled.
2. Create an R2 API token restricted to this bucket with object read, write, and
   delete permissions. Use its Access Key ID and Secret Access Key only in the
   backend environment.
3. Configure the backend environment (normally `backend/.env`, which is
   gitignored and excluded from the Docker build):

   ```env
   R2_ACCOUNT_ID=1d6c372f19ca929e2de807bc374fcdae
   R2_ACCESS_KEY_ID=<server-only access key>
   R2_SECRET_ACCESS_KEY=<server-only secret>
   R2_BUCKET_NAME=super100-media
   R2_REGION=auto
   R2_ENDPOINT=https://1d6c372f19ca929e2de807bc374fcdae.r2.cloudflarestorage.com
   API_PUBLIC_URL=https://api.super100.online
   R2_UPLOADS_ENABLED=true
   ```

   `API_PUBLIC_URL` is the public origin of the API, without `/api/v1`. It is
   used to persist stable API media locators; R2 credentials must not be added
   to `client/.env`, Next.js build arguments, or Expo variables.
4. Configure bucket CORS for the actual admin website origin(s), not `*`:

   ```json
   [
     {
       "AllowedOrigins": ["https://your-web-app.example.com"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

   `ETag` must be exposed because the browser sends each completed part's ETag
   to the authenticated completion endpoint.
5. Add an R2 lifecycle rule to abort incomplete multipart uploads after one
   day. The application stores upload sessions for 24 hours and offers an
   authenticated cancellation endpoint; the bucket lifecycle rule cleans up
   abandoned multipart sessions after process or network failures.

## Local development and tests

For local API development, use a dedicated development bucket and put its
credentials in the ignored `backend/.env`. Use
`API_PUBLIC_URL=http://localhost:5000`. The real credential values are not
needed for tests; `backend/tests/env.ts` sets placeholders and the R2 tests
mock AWS SDK requests and presigning.

From the repository root:

```bash
npm --prefix backend ci
npm --prefix backend run build
npm --prefix backend test -- --runTestsByPath tests/r2Storage.test.ts tests/r2Upload.test.ts tests/mediaCompatibility.test.ts tests/subjects.test.ts tests/securityFixes.test.ts
```

The backend validates R2 credentials, endpoint, bucket, and `API_PUBLIC_URL`
at application startup. Missing values fail startup with variable names only;
secret values are never logged.

## Upload flow

- Existing admin routes remain: `/upload-course-video` and
  `/admin/subjects/:subjectId/upload`. They accept disk-backed uploads and the
  backend streams the temporary file to R2 with AWS SDK multipart upload
  (`16 MiB` parts, bounded concurrency). The subject route retains its scoped
  subject-admin authorization.
- The web admin uploads course videos, subject videos/PDFs, slides, and notes
  directly from the browser using new multipart helper routes. The backend
  authenticates the admin, checks subject ownership where applicable, creates
  an upload record and R2 multipart ID, and returns short-lived presigned
  `UploadPart` URLs. The browser uploads `16 MiB` chunks with four concurrent
  requests and reports progress. It then submits ordered part numbers and ETags
  to the backend.
- Completion checks session ownership/expiry, validates part count, completes
  only that session's object, and verifies its object key, content type, and
  exact expected size with `HeadObject` before returning metadata. Failed
  verification deletes the just-created R2 object. The client can cancel an
  active upload; the backend aborts the multipart session.
- Current video and subject upload limits are `10 GiB`. Configure the
  production reverse proxy and request body limits to support the intended
  maximum, or use the browser-to-R2 multipart routes (which do not send the
  media body through the API).
- Keys are unique, sanitized, and use the `course-images/`, `videos/`, `hls/`,
  `images/`, `pdf-notes/`, `slides/`, `subtitles/`, or `thumbnails/` prefixes.
  Existing `public_id`/URL fields stay API-compatible. New records identify
  R2 by their prefixed object key; old Drive UUID IDs and URLs are unchanged.

## Private course playback

The bucket remains private. Stable `/api/v1/media/...` URLs redirect only
public image prefixes to five-minute presigned R2 GET URLs. Direct access to
private `videos/`, `hls/`, `pdf-notes/`, `slides/`, and `subtitles/` locators is
denied.

Course video, HLS, and subtitle URLs are presigned for two hours only after
existing course or subject access checks pass. This covers the lifetime of a
56-minute playback session, including byte-range requests made while seeking.
Private PDFs and slides are presigned for 90 minutes. The course-content
endpoints already enforce enrollment/payment/preview access; subject-content
endpoints omit locked media and sign only content the caller can view.
Previously stored Drive URLs are returned unchanged. R2 upload keys/credentials
are never used as student credentials. Presigned URLs are bearer links; anyone
who obtains one can use it until its expiry, so keep the two-hour lifetime
limited to video playback and do not log or publish the URLs.

There is no current FFmpeg/HLS encoding worker. R2 stores the original video;
it does not encode or generate thumbnails. A future worker can produce
360p/480p/720p/1080p renditions, an HLS master playlist, segments, and
thumbnails. For private HLS, the playback service must authorize the course
before issuing access and sign/rewrite every playlist and segment URI (or proxy
each request); signing only the master playlist is insufficient.

## Troubleshooting

- **Startup reports missing R2 variables:** set all `R2_*` values and
  `API_PUBLIC_URL` in the backend secret store, then restart the backend.
- **Browser part upload fails or has no ETag:** verify the bucket CORS origin
  exactly matches the admin site's origin, `PUT` is allowed, and `ETag` is in
  `ExposeHeaders`. Also verify the web CSP permits the R2 S3 endpoint.
- **Signature or authorization failure:** verify the token is scoped to the
  target bucket, the endpoint/account ID match, the region is `auto`, and the
  server clock is synchronized. Do not copy secret keys into logs while
  debugging.
- **Large upload fails before reaching the browser uploader:** verify API
  ingress body and timeout settings. Browser multipart transfers should use
  the presigned flow and only send control requests through the API.
- **Private video returns 403:** use the authorized course-content endpoint;
  stable private media locators are not public playback URLs. Video playback
  links expire after two hours and are refreshed by reopening the authorized
  course-content endpoint.

## Deployment and rollback

Before deploying, populate the backend environment in the deployment secret
store and verify bucket CORS/lifecycle configuration. The repository's
production workflow builds and publishes the backend and client images. On the
deployment host, the equivalent Compose update/restart commands are:

```bash
docker compose config --quiet
docker compose pull backend client
docker compose up -d --no-build backend client
docker compose ps backend client
docker compose logs --tail=100 backend
```

The backend must become healthy before the client is considered deployed.
Do not delete the bucket or alter existing media records when rolling back.
To pause new R2 writes, set `R2_UPLOADS_ENABLED=false` in the backend
environment and restart it; existing R2 reads and Drive URLs remain readable.
Rollback only to an application image that understands the R2 API locators and
private playback signing. An older image without R2 read support cannot serve
new R2-backed records, so keep the previous R2-compatible image available.
Re-enable uploads with `R2_UPLOADS_ENABLED=true` after validation.
