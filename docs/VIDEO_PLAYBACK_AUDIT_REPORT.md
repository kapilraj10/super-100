# Video Playback Error Audit Report

## Scope
Audit and targeted fixes for private course video playback on Cloudflare R2 across:
- Backend: Node.js/Express (`backend/`)
- Web: Next.js/React (`client/`)
- Mobile: Expo/React Native (`super100/`)

Reported issues:
- **Error A:** Android/web playback fails with `Source error Response code: 403`
- **Error B:** Android native playback fails with `MediaCodecVideoRenderer error ... Decoder failed: c2.mtk.avc.decoder` for `video/avc avc1.640033`, `1920x1334`, `25.0 fps`, High profile / Level 5.1

No full rewrite was performed. Existing APIs, DB structures, auth flow, and private R2 access model were preserved.

## Audit Summary

### Video access architecture (actual)
- Private media is stored in Cloudflare R2 and served through presigned S3 GET URLs (`backend/services/r2Storage.service.ts:createR2DownloadUrl`).
- Course content resolves stored private media URLs to presigned URLs before returning to authorized clients (`backend/utils/privateMedia.ts:resolvePrivateMediaUrl`, used by `backend/controllers/course.controller.ts:getCourseByUser/sanitizedCourseContent`).
- Video URL TTL was configured to 2 hours; PDF/slide/subtitle TTL 90 minutes (`backend/utils/privateMedia.ts`).
- Web uses a custom HTML5 player (`client/app/utils/VideoPlayer.tsx`) wrapped by `client/app/utils/CoursePlayer.tsx`.
- Mobile uses Expo `VideoView` for direct/native URLs and a WebView player for YouTube/VdoCipher (`super100/screens/courses/course.player.screen.tsx`, `super100/components/courses/web.lesson.player.tsx`).
- VdoCipher native resolution endpoint exists (`/api/v1/resolve-video-url`) and is separate from R2 playback.

## Root Cause Findings

### Error A — HTTP 403 (Cloudflare R2 presigned URL expiry/range revalidation)
**Root cause (confirmed by code path):** private R2 video URLs were minted as time-limited presigned URLs (2h) and embedded in course-content responses. The players used the URL directly with no refresh/re-sign flow.
- Initial playback can succeed while the URL is valid.
- Seeking/scrubbing/buffering can issue new HTTP Range requests. If the presigned URL expired (or became invalid for a later request), R2/S3 returns **403**.
- Pausing/resuming after expiry, long sessions, or background/foreground recovery could also hit an expired URL.
- The mobile app additionally cached resolved direct URLs for 10 minutes (`super100/utils/api.ts`), but there was no R2 re-authorization endpoint when the signed URL expired.

**Evidence (pre-fix):**
- `backend/services/r2Storage.service.ts`: `createR2DownloadUrl` clamped expiry to max 7200s.
- `backend/utils/privateMedia.ts`: video TTL 7200s, docs 5400s.
- `backend/controllers/course.controller.ts:getCourseByUser`: returned resolved (signed) URLs in content payload.
- `client/app/utils/VideoPlayer.tsx`: no `error` handler, no URL refresh/retry.
- `super100/screens/courses/course.player.screen.tsx`: on player error only surfaced message and manual retry with same source; no signed-URL refresh.
- No playback-refresh endpoint in backend routes.

**Contributing factors ruled out:**
- Public/private bucket exposure was not used; bucket remains private and access is via presigned URL.
- R2 S3 client config uses path-style endpoint and validated account/bucket/endpoint (`assertR2Config`).
- 403 handling was not confused with decoder errors in UI before; there was simply no dedicated handling.

### Error B — Android MediaCodec decoder failure (device/codec compatibility)
**Root cause (most likely, based on reported format + code audit):** the affected asset is encoded as **H.264/AVC High profile (avc1.640033), Level 5.1, 1920x1334, 25 fps**. This is a high-risk format for Android hardware decoders, especially MediaTek `c2.mtk.avc.decoder`.
- **Non-standard/odd dimension:** 1334px height is uncommon (not mod-16/mod-2 friendly for many pipelines) and can exceed device-specific alignment/stride expectations.
- **High profile + Level 5.1:** more demanding than Baseline/Main; some mid-range devices support 1080p but reject specific profile/level/feature combinations.
- **No compatibility/transcode pipeline found:** backend upload flow stores original uploaded video as-is (`uploadR2*`/multipart completion). No ffmpeg/mediaconvert/transcode job/service exists.
- **No fallback/diagnostic path:** mobile/web surfaced generic playback failure; native path did not classify decoder failures.

**Important limitation:** the exact failing asset binary was not available in this workspace for `ffprobe` verification, and no physical MediaTek device was available. The conclusion is based on reported decoder error + metadata and repository code inspection. Decoder failure can also be triggered by a malformed container/moov atom/bitstream, but the profile/level/dimension combination is a strong incompatibility indicator.

## Changes Implemented

### 1) Backend: authorized playback URL refresh endpoint
**Files:**
- `backend/utils/privateMedia.ts`
- `backend/controllers/course.controller.ts`
- `backend/routes/course.route.ts`

**What changed:**
- Added `privateMediaObjectKeyFromValue()` to safely extract/validate private R2 media keys from stored keys, `/api/v1/media/...` URLs, or presigned R2 URLs.
- Added `signPrivateMediaKey()` / `signedUrlTtlForKey()` for consistent TTL selection (videos/hls/subtitles 2h, docs/slides 90m).
- Added `POST /api/v1/refresh-video-playback-url` (`videoLimiter` + auth) handled by `refreshVideoPlaybackUrl`.
- Refresh flow re-authorizes access using course/content identity (`courseId` + `contentId`, or demo `courseId` + `demo`) and only signs the matching private video key.
- Response returns a fresh signed URL (`{ success: true, video: { url, key } }`); no secrets/signed source URL logged.

**Why:** allows safe recovery after presigned URL expiration without making R2 public.

### 2) Web player: controlled refresh/retry and error classification
**Files:**
- `client/app/utils/VideoPlayer.tsx`
- `client/app/utils/CoursePlayer.tsx`
- `client/app/components/Course/CourseContentMedia.tsx`
- `client/app/components/Course/CourseDetails.tsx`
- `client/app/components/Batch/BatchSubjectPage.tsx`

**What changed:**
- Added HTML5 video error handling (`error` event) with controlled messaging.
- Detects likely decoder/unsupported-format errors and shows a clear compatibility message (no endless retry).
- For private R2 playback errors that look like expired/inaccessible signed URLs, requests a fresh URL from `/api/v1/refresh-video-playback-url` (CSRF-aware), swaps `video.src`, restores playback position, and resumes when appropriate.
- Added manual Retry button for recoverable errors; retry uses refresh for private R2 sources.
- Prevents duplicate refresh storms with an in-flight refresh promise + short cooldown.
- `CoursePlayer` now passes `courseId/contentId/demo` context needed for authorized refresh.

**Why:** fixes the 403-expired-link failure mode for long playback/seeking and gives actionable UX for decoder incompatibility.

### 3) Mobile (Expo) native player: signed URL refresh and clearer decoder messaging
**Files:**
- `super100/utils/api.ts`
- `super100/screens/courses/course.player.screen.tsx`
- `super100/components/courses/web.lesson.player.tsx`

**What changed:**
- Added `isPrivateR2PlaybackUrl()` and `refreshVideoPlaybackUrl()` API helper (`POST /refresh-video-playback-url`).
- Native `expo-video` error handler now:
  - detects probable expired private signed URL failures and attempts one authorized refresh;
  - replaces source with refreshed URL, restores seek position, resumes playback;
  - classifies decoder/unsupported-format failures and shows a compatibility message (no blind retry loop).
- Added web-player (VdoCipher/YouTube WebView) error forwarding details for decode/unsupported cases.
- Kept VdoCipher/YouTube flow unchanged except better error messaging.

**Why:** mobile playback can recover from expired signed URLs during long sessions/seeks; MediaCodec decode failures are surfaced clearly.

### 4) Audit/report artifact
- `docs/VIDEO_PLAYBACK_AUDIT_REPORT.md` (this report)

## Files / Functions Responsible (key)

| Area | File | Function / responsibility |
|---|---|---|
| R2 presign | `backend/services/r2Storage.service.ts` | `createR2DownloadUrl` (signs GET URL; expiry clamp) |
| Private URL resolution | `backend/utils/privateMedia.ts` | `resolvePrivateMediaUrl`, `resolvePrivateMaterial` |
| Course content delivery | `backend/controllers/course.controller.ts` | `sanitizedCourseContent`, `getCourseByUser` (returns signed video URLs) |
| New refresh endpoint | `backend/controllers/course.controller.ts` | `refreshVideoPlaybackUrl` |
| Route | `backend/routes/course.route.ts` | `POST /refresh-video-playback-url` |
| Web wrapper | `client/app/utils/CoursePlayer.tsx` | selects VdoCipher/YouTube/HTML5 source |
| Web HTML5 player | `client/app/utils/VideoPlayer.tsx` | playback engine, seek, error handling, refresh/retry |
| Mobile course player | `super100/screens/courses/course.player.screen.tsx` | source resolution, expo-video lifecycle, error/refresh handling |
| Mobile web player | `super100/components/courses/web.lesson.player.tsx` | VdoCipher/YouTube iframe playback error forwarding |
| Mobile API | `super100/utils/api.ts` | `resolveVideoSource`, `refreshVideoPlaybackUrl` |

## Database / Migration Changes
- **None.** No schema or migration changes.

## Video Compatibility Recommendations

For Android compatibility (especially MediaTek), provide a web/mobile-safe transcode target:
- Container: MP4
- Video: H.264/AVC, **Main** (or Baseline), **Level 4.1** (or lower as needed)
- Pixel format: `yuv420p`
- Resolution: keep within 1080p and use even dimensions (e.g. 1920x1080/1280x720); avoid odd sizes like 1920x1334
- Frame rate: 25/30 fps constant or sane CFR
- Audio: AAC-LC, 48kHz, stereo
- Fast start: `-movflags +faststart`
- Keyframes: regular GOP (e.g. 2s) for seeking
- Bitrate: reasonable for resolution (e.g. 1080p ~2.5-5 Mbps)

**Recommended ffmpeg profile (example):**
```bash
ffmpeg -i input.mp4 \
  -map 0:v:0 -map 0:a:0? \
  -c:v libx264 -profile:v main -level:v 4.1 -pix_fmt yuv420p \
  -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30" \
  -preset medium -crf 23 -maxrate 5000k -bufsize 10000k \
  -c:a aac -b:a 128k -ac 2 -ar 48000 \
  -movflags +faststart \
  output_compatible.mp4
```

**Pipeline recommendation (not blindly applied):**
- Do not transcode every existing video by default.
- Probe uploads with `ffprobe` (codec/profile/level/pix_fmt/width/height/fps/audio/moov position).
- Mark assets as `compatible`/`needs_transcode`/`failed`.
- Keep original + compatible rendition; serve compatible to mobile/web by default.
- Run background transcode jobs with retry/failure status and logs (no secrets).
- Preserve original quality where already compatible.

## Test Results

### Executed
- `cd backend && npx jest --runInBand tests/r2Storage.test.ts tests/mediaCompatibility.test.ts --runTestsByPath` — **PASS** (2 suites, 11 tests).
- `cd backend && npx tsc --noEmit -p tsconfig.json` — **PASS** (no output/errors).

### Not executed (environment/availability limits)
- Real Cloudflare R2 playback against expired signed URL (requires deployed env/credentials).
- Real Android MediaTek hardware reproduction of `c2.mtk.avc.decoder` failure.
- End-to-end browser seek after TTL expiry.
- Mobile Expo runtime/build verification on device.
- Full project lint/typecheck for `client` and `super100`.

## Remaining Issues / Risks
- **No automatic transcode pipeline implemented** (by design/minimal-change constraint). Incompatible existing assets (like the reported High@L5.1 1920x1334 file) will still fail on affected decoders until re-encoded.
- Refresh endpoint depends on client sending `courseId` + `contentId` (or demo). Legacy callers not updated will not auto-refresh; updated web/mobile paths were covered.
- Presigned URL TTL remains 2h (as requested previously). Refresh mitigates expiry but does not eliminate the fundamental expiring-URL model.
- `resolveDirectVideo` still returns VdoCipher stream URLs; if VdoCipher-issued URLs expire, mobile has no VdoCipher-specific refresh beyond restarting resolution.
- No `ffprobe` metadata capture/storage was added for uploaded videos.
- Backend tests for the new endpoint were not added (existing test suites pass).

## Deployment Instructions

1. **Backend**
   - Deploy backend with new route: `POST /api/v1/refresh-video-playback-url`.
   - Ensure env vars remain configured: `R2_*`, `API_PUBLIC_URL`, auth secrets.
   - Confirm CORS/CSRF allows POST from web origin.

2. **Web (Next.js)**
   - Deploy client containing `VideoPlayer`/`CoursePlayer` refresh handling.
   - Clear CDN/build cache if needed.

3. **Mobile (Expo)**
   - Ship updated app build (JS update if using EAS Update and native modules unchanged; otherwise new binary as per release process).
   - Validate on MediaTek and non-MediaTek Android devices.

4. **Media remediation (for Error B assets)**
   - Identify affected videos (probe for High profile, >L4.1, odd dimensions, non-yuv420p).
   - Re-encode to H.264 Main L4.1 yuv420p AAC MP4 + faststart.
   - Replace or attach compatible rendition; keep original.

5. **Post-deploy verification**
   - Play private R2 video >2h or simulate expiry and confirm refresh+resume.
   - Seek forward/backward repeatedly.
   - Confirm 403 no longer blocks playback after refresh.
   - Confirm incompatible codec shows friendly message (no infinite retry).
   - Confirm PDF/slide signed URLs still resolve with 90-min TTL.

## Security Notes
- Private R2 objects remain private; no public bucket policy changes.
- No R2 credentials hardcoded.
- Refresh endpoint requires authentication and course/content authorization before signing.
- Signed URLs are not logged by added code.
