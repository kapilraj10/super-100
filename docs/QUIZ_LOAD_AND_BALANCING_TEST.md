# Super100 quiz load and load-balancing test

## Findings

Super100 has a Next.js web client and an Expo React Native client. Both use the Express API under `/api/v1`. MongoDB stores quiz questions and attempt documents through Mongoose. Redis stores sessions, rate-limit counters and public quiz and leaderboard caches. The web client authenticates with cookies and uses CSRF protection for writes. Expo uses bearer tokens. Both rely on server-side session ownership and revocation checks. The Compose deployment runs the backend as a Node cluster with two workers by default, exposes origin port 5007, and checks `/health/ready`. The repository documents Cloudflare in front of the origin. The actual production proxy configuration and database capacity were unavailable for this test.

Before the change, web details and the take page both issued `POST /start-attempt`. Quiz details downloaded the whole question set, which start sent again. The server checked quiz visibility, linked-course access and the Mock schedule, then read the most recent active attempt and inserted an attempt if none appeared. Completing an attempt read the quiz, scored the entire posted answer batch, saved the attempt and waited on leaderboard cache invalidation and study analytics. Both clients could restart the timer on resume. The result route fetched the saved score and answer review.

The baseline 400-user burst failed **764 of 1,760 HTTP requests (43.40%)**, with **6.79 s p95** and **8.04 s p99**. The default global Redis limiter shared a 1,000-request bucket across all students on the same IP. The baseline did not save separate counts by error status. It reported zero request timeouts. MongoDB examined all **1,500** seeded courses for a negative reverse quiz lookup and **20** historical attempts for a negative resume lookup. Source inspection also confirmed both quiz write races. Existing performance reports covered mixed application endpoints. This test isolates the quiz journey and directly checks attempt and score consistency.

## What changed

- **Start and resume.** `POST /start-attempt` creates or resumes one active attempt per student and quiz. It supplies the original start time, deadline and remaining time. A client with a stored attempt ID can recover a completed result when a submit response was lost. The API still enforces linked-course, subscription, visibility and Mock scheduling rules.
- **Answer submission.** The app already sends one answer batch at completion. `POST /attempts/:id/submit` validates the batch and uses one conditional MongoDB update for answers, status and score. The first valid write wins. A replay returns the committed result. The server derives elapsed time and accepts an in-flight submission within 15 seconds of the deadline. A later uncommitted batch receives a clear expiry error. The leaderboard invalidation and study-time updates run after the result is sent and run only for the winning submission. A worker exit or a secondary write failure can leave study analytics incomplete while the result remains durable.
- **Reads and security.** `GET /get-quiz/:id?summary=true` serves metadata without questions. Start provides the student question set with correct options and explanations stripped. The trusted question cache holds at most 16 revisions per worker for up to a minute, skips retention for question sets over 1 MiB, and shares a pending load for concurrent requests. Start and submit read current quiz metadata and check the revision before using cached questions. The existing Redis public cache is versioned on quiz admin writes. Private attempt responses use `Cache-Control: private, no-store`. `GET /attempts/:id?summary=true` omits review and is used by the mobile result screen. The full review remains owner/admin protected. Editing quiz questions or grading rules invalidates the current question revision. Affected students can restart where scheduling permits. A completed attempt keeps its score and the UI explains when a review from a prior revision is unavailable.
- **Shared-IP traffic.** A valid signed access token gives the specific quiz routes a per-user global rate bucket. Anonymous and invalid-token traffic still uses the IP bucket. Protected attempts still require an owned, live Redis session. Start and submit retain the tighter per-user quiz mutation limiter. JWT signatures already verified earlier in the same request are reused, and session and user cache lookups use one Redis round trip.
- **Clients.** The web take page now starts once and consumes that response directly. Expo previews questions on demand. Both clients show a starting state, guard repeat taps and submissions, and restore unfinished selections for the same student, quiz and attempt on the same browser tab or device. They recompute the timer after resuming and offer retry when a response is lost. Browser drafts use session storage and mobile drafts use AsyncStorage. Answers reach the server as one batch. Offline selections after a missed deadline cannot be submitted as timely answers.
- **Diagnostics.** Attempt handlers attach a request ID, use bounded MongoDB waits, log safe operation errors, and return a retryable 503 for database failures. Existing Redis readiness and optional request timing diagnostics remain available. The private records and answer keys are excluded from the shared public cache.
- **Excel import.** The importer supplies ExcelJS the exact upload bytes as an `ArrayBuffer`. This fixes the conflicting Node and ExcelJS `Buffer` declarations and preserves multipart workbook import.

### Indexes

| Collection and index | Purpose | Local explain comparison |
|---|---|---|
| `courses` · `quizzes_1` (sparse multikey) | Finds a course that references the quiz when the quiz has no `courseId`. Costs index maintenance when course quiz links change. | Negative lookup changed from 1,500 documents examined to an index scan with 0 keys and 0 documents examined. |
| `attempts` · `userId_1_quizId_1_status_1_createdAt_-1` | Locates the latest active attempt without scanning completed history. Costs an index entry per attempt and a key change on completion. | Negative lookup changed from 20 keys and 20 documents to 0 keys and 0 documents. |
| `attempts` · `one_active_quiz_attempt` | Unique `{userId, quizId}` only for records with `activeSlot: true`. New starts and race retries share this constraint. The index entry is removed when an attempt completes or expires. | The integration and load checks exercise simultaneous starts and the exact persisted attempt count. |

The migration builds indexes without rewriting, deleting, or deduplicating legacy attempts. A normal resume can use a matching legacy attempt. The new API verifies the unique index before creating an attempt.

## Repeat the isolated test

Run these commands from the repository root on a test machine with Node, npm dependencies, k6, MongoDB and Redis installed. Use dedicated loopback MongoDB and Redis instances. The fixture refuses to write over an existing session file and the k6 script accepts only a loopback API URL. Keep the fixture file private because it contains synthetic bearer tokens.

```bash
umask 077
ROOT="$PWD"
RUN="$(mktemp -d /tmp/super100-quiz.XXXXXX)"
mkdir "$RUN/mongo"
mongod --dbpath "$RUN/mongo" --bind_ip 127.0.0.1 --port 27187 \
  --wiredTigerCacheSizeGB 0.5 --fork --logpath "$RUN/mongo.log" --pidfilepath "$RUN/mongo.pid"
redis-server --bind 127.0.0.1 --port 16487 --save '' --appendonly no \
  --daemonize yes --pidfile "$RUN/redis.pid" --logfile "$RUN/redis.log"
npm --prefix backend run build
(
  cd "$RUN"
  exec env QUIZ_LOAD_API_PORT=15089 QUIZ_LOAD_WORKERS=2 \
    node "$ROOT/backend/load/quiz-fixture.cjs" "$RUN/final.json"
) >"$RUN/api.log" 2>&1 &
API_PID=$!
```

Wait for `Quiz fixture ready` in `$RUN/api.log`. The fixture reuses the compiled API, builds its indexes, and creates 400 valid sessions in Redis, a 40-question quiz, 1,500 synthetic course documents, and 8,000 historical attempts in a fresh MongoDB database. Running the fixture from `$RUN` keeps the working directory separate from the repository's application environment files.

```bash
node backend/load/mongo-sample.cjs >"$RUN/mongo-samples.jsonl" &
SAMPLE_PID=$!
pidstat -rud -p "$(cat "$RUN/mongo.pid")" 1 >"$RUN/mongo-pidstat.txt" &
PIDSTAT_PID=$!

WORKERS=2 THINK_SECONDS=15 START_SPREAD_SECONDS=4 SUBMIT_SPREAD_SECONDS=4 \
  QUIZ_FIXTURE="$RUN/final.json" OUTPUT_DIR="$RUN/steps" bash backend/load/run-quiz-steps.sh

node backend/load/verify-quiz-fixture.cjs "$RUN/final.json" 1050

WORKERS=2 VUS=400 THINK_SECONDS=15 QUIZ_FIXTURE="$RUN/final.json" \
  k6 run --quiet --summary-export="$RUN/burst-400.json" backend/load/quiz-journey.js

kill "$SAMPLE_PID" "$PIDSTAT_PID"
```

The stepped command tests **50, 100, 200, 300 and 400** active VUs, one journey per student at each level. Default thresholds require zero failures, all integrity checks, p95 under 1,500 ms overall and for each endpoint, and overall p99 under 3,000 ms. The runner stops if a stage fails. Use `QUIZ_STAGES=300` or `QUIZ_STAGES=400` against the isolated fixture for a bounded diagnostic run after inspecting a failed stage. The separate burst command starts users within one second and spreads submissions over 1.125 seconds after a 15-second think time. Each VU reads quiz details, starts and receives questions, submits all 40 selections, then fetches the full result and review. Every fifth VU races two starts and two conflicting submissions. Checks verify stable attempt IDs, no answer-key exposure during start, a single persisted score, and the saved review. The verifier checks the number of saved attempts and unique stored question indexes. Use a fresh fixture for repeated full matrices or adjust the verifier's expected completed count to include prior runs.

The two-worker test uses Node cluster round-robin on loopback and labels responses with a test-only worker header. Both workers use the same MongoDB and Redis stores. A test with `QUIZ_LOAD_WORKERS=1` and `WORKERS=1` gives a single-worker comparison. On isolated staging, repeat the exercise through the real ingress from an independent generator and include cookie/CSRF sessions, media-heavy quizzes and representative weak mobile connectivity. Keep application rate limits, health checks, pool sizes and proxy settings at their target deployment values. Check request distribution and readiness transitions, including removing a staging worker before the next cohort, and confirm that retries across workers return the original attempt or result.

Stop only the processes started for this fixture once results are captured. Leave the private test directory available for comparison or discard it using the test machine's normal cleanup process.

```bash
kill "$API_PID"
kill "$(cat "$RUN/redis.pid")" "$(cat "$RUN/mongo.pid")"
```

## Measured local results

The workstation used an Intel Core i5-6300U with 2 physical cores, 4 logical CPUs and 15 GiB RAM. Node was v24.21.0, MongoDB v8.0.32, Redis v8.0.5 and k6 v2.3.0. The API, generator, MongoDB and Redis shared the same machine. The Mongo pool was 2–30 connections per worker with a 5-second wait-queue limit on the optimized builds. No real students, production hosts, TLS proxy or media CDN were involved.

The final matrix used `WORKERS=2 THINK_SECONDS=15 START_SPREAD_SECONDS=4 SUBMIT_SPREAD_SECONDS=4` with the commands above. The burst used `WORKERS=2 VUS=400 THINK_SECONDS=15` and the default one-second start spread. The installed k6 binary was invoked as `/snap/k6/current/bin/k6` using `K6_BIN` for the matrix. There were **zero HTTP failures, 4xx, 5xx, or timeouts** at every final stage and in the burst. All response-integrity checks passed. Rates include the think time.

| Final run | Requests | Requests/s | Wall time (s) | p50 (ms) | p90 (ms) | p95 (ms) | p99 (ms) | Worker 1 / 2 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 50 VUs | 220 | 9.77 | 22.52 | 32 | 86 | 114 | 178 | 117 / 103 |
| 100 VUs | 440 | 19.42 | 22.65 | 31 | 79 | 100 | 148 | 220 / 220 |
| 200 VUs | 880 | 38.81 | 22.68 | 49 | 101 | 120 | 172 | 434 / 446 |
| 300 VUs | 1,320 | 58.07 | 22.73 | 54 | 111 | 133 | 173 | 682 / 638 |
| 400 VUs | 1,760 | 76.73 | 22.94 | 119 | 261 | 343 | 492 | 934 / 826 |
| 400 VUs, one-second burst | 1,760 | 79.76 | 22.07 | 296 | 2,061 | 2,595 | 3,097 | 978 / 782 |
| 400 VUs, fresh fixture on final build | 1,760 | 72.96 | 24.12 | 253 | 982 | 1,139 | 1,306 | 912 / 848 |

At 400 VUs in the matrix, endpoint p95s were **301 ms** for details, **254 ms** for start and question fetch, **467 ms** for submit and **160 ms** for the full result. In the one-second burst, details reached **2,976 ms p95** and start reached **2,285 ms p95**. The burst missed the latency thresholds even though all 400 journeys completed correctly. The database verifier found exactly **1,450** new completed attempts across the matrix and burst with no malformed answer batches. An earlier one-worker run at 200 VUs had zero request failures but reached **3,764 ms p95**. The earlier two-worker implementation reached **2,765 ms p95** in its 400-VU one-second burst with zero failures. A repeat on a fresh fixture after the final rebuild again passed all thresholds. The verifier found 400 completed attempts with no malformed answers. It used the matrix timings with `VUS=400` on port 15090. These runs shared the workstation with Redis, MongoDB and the load generator, so their differences cannot be assigned to any single code change.

For baseline reproduction, run the fixture with one worker from an isolated checkout built at `c6e6812` using this runbook's fixture and journey files. The original command used `BASELINE=1 THINK_SECONDS=15 VUS=400 QUIZ_FIXTURE=/tmp/super100-quiz-isolated/baseline.json /snap/k6/current/bin/k6 run --quiet --summary-export=/tmp/super100-quiz-isolated/baseline-400.json backend/load/quiz-journey.js`. It completed in 26.23 s at 67.10 requests/s, with p50 **190 ms**, p90 **5,448 ms**, p95 **6,798 ms**, and p99 **8,048 ms**. Its k6 thresholds failed. Baseline `BASELINE=1` exercises the legacy full quiz detail payload, while the final client uses the summary query.

MongoDB during the final matrix and burst averaged **13.1% of one CPU core** over one-second samples and peaked at **50%**. Sampling observed **285 MiB** peak resident memory, **8 active connections**, **106 open connections** server-wide including idle connections from earlier fixture workers, and up to **830 Mongo read/write operations per sample**. The local MongoDB log recorded zero slow-query entries during the sampled window at its default 100 ms threshold. This does not measure production database usage or CPU from the proxy and apps.

### Capacity limits

The 4-second cohort passed the local 400-user target. The one-second cold-start workload still showed elevated API latency, and Node cluster coverage applies to a single host. Browser bootstrap calls, app login and refresh storms, proxy/TLS behavior, image downloads and mobile network loss were not load-tested. Very large quiz catalogs still use the existing list contract and should be measured separately if they start competing with the quiz endpoints. A production capacity decision needs the same staging journey with the real ingress, the real process/resource budgets, and independent traffic generation.

## Tests and file inventory

- **Backend** · `npm --prefix backend run build` and `MONGOMS_VERSION=8.0.32 MONGOMS_SYSTEM_BINARY=/usr/bin/mongod npm --prefix backend test -- --detectOpenHandles`. All 19 suites and 163 tests passed. The index migration also completed against the isolated fixture database. The suite exercised parallel start and submission, malformed answers, duplicate choices, deadlines and reconnects, an admin edit during an active attempt, summary and review boundaries, and Excel import.
- **Web** · `cd client && ./node_modules/.bin/tsc --noEmit` and `npm run lint`. Type check and lint passed. Lint reports pre-existing hook warnings in other areas.
- **Expo** · `cd super100 && ./node_modules/.bin/tsc --noEmit` and `npm run lint`. Both passed. Native-device UI and loss-of-network testing require a staging build.

| File | Change |
|---|---|
| `backend/.env.example` | Documented the bounded Mongo pool wait option. |
| `backend/app.ts` | Parses cookies before global rate-limiter key selection. |
| `backend/controllers/attempt.controller.ts` | Concurrency-safe start/submit, deadline and replay handling, bounded owner-scoped results/history, request IDs and sanitized error logging. |
| `backend/controllers/quiz.controller.ts` | Metadata-only details, filter validation, grading revision updates and Excel import buffer fix. |
| `backend/middleware/auth.ts` | Reuses verified claims and reads session/user cache together while continuing to enforce session ownership. |
| `backend/models/attempt.model.ts` | Active slot, expiry, grading revision and query indexes. |
| `backend/models/course.model.ts` | Reverse quiz lookup index. |
| `backend/models/quiz.model.ts` | Question and grading revision field. |
| `backend/package.json` | Index migration command. |
| `backend/scripts/migrate-quiz-indexes.ts` | Builds the attempt and course indexes through Mongoose. |
| `backend/tests/quizConcurrency.test.ts` | Concurrency, deadline, authorization-boundary and Excel integration checks. |
| `backend/utils/db.ts` | Bounded pool checkout wait. |
| `backend/utils/quizCache.ts` | Coalesces shared public cache fills. |
| `backend/utils/quizQuestions.ts` | Bounded revision-keyed worker cache and student-safe question projection. |
| `backend/utils/quizSchedule.ts` | Reuses the Nepal date formatter and avoids formatting unscheduled quizzes. |
| `backend/utils/rateLimit.ts` | Uses a signed-user key on quiz routes while keeping the existing anonymous IP key. |
| `backend/utils/session.ts` | Fetches owned session and cached user in one Redis command. |
| `backend/utils/token.ts` | Reuses parsed HMAC keys and verified request claims. |
| `client/app/components/Quiz/quizDraft.ts` | Browser-tab draft storage and session-aware quiz errors. |
| `client/app/quizzes/[id]/page.tsx` | Navigates directly to the quiz, displays start/resume state, and fetches metadata. |
| `client/app/quizzes/[id]/take/page.tsx` | Single start, deadline-based timer, draft recovery and explicit retries. |
| `client/app/results/[id]/page.tsx` | Result retry and grading-revision review handling. |
| `client/redux/features/quiz/quizzesApi.ts` | Updated detail/start payloads and quiz mutation request timeouts. |
| `super100/screens/quiz/quiz.details.screen.tsx` | Metadata, on-demand preview and guarded start/resume navigation. |
| `super100/screens/quiz/quiz.take.screen.tsx` | Timer/resume behavior, draft storage, submit and retry guards. |
| `super100/screens/quiz/quiz.result.screen.tsx` | Uses the lighter result summary. |
| `super100/screens/quiz/quiz.review.screen.tsx` | Handles unavailable reviews and retry recovery. |
| `super100/utils/api.ts` | Communicates resume IDs and parses updated quiz contracts. |
| `super100/utils/quizDraft.ts` | Device-local draft storage scoped by user and quiz. |
| `backend/load/quiz-fixture.cjs` | Seeds synthetic sessions and starts one or two loopback API workers. |
| `backend/load/quiz-journey.js` | k6 classroom journey and integrity/latency thresholds. |
| `backend/load/run-quiz-steps.sh` | Stepped load runner. |
| `backend/load/mongo-sample.cjs` | Aggregate Mongo telemetry sample. |
| `backend/load/verify-quiz-fixture.cjs` | Read-only check of persisted attempts and answers. |
| `docs/QUIZ_LOAD_AND_BALANCING_TEST.md` | Runbook, findings, measurements, deployment and rollback. |

## Deployment

1. Test the release images and confirm capacity through isolated staging ingress. Save the current backend and web image digests. Verify a recent database backup exists and schedule the change between quizzes to avoid overlapping old and new write logic.
2. From the deployment Compose directory, supply the approved image digests already used by the deployment workflow. Apply the migration before promoting the new API. The migration uses the backend service's existing environment and MongoDB connection. Prefer an account authorized to create indexes.

   ```bash
   export BACKEND_IMAGE='<new backend image digest>' CLIENT_IMAGE='<new client image digest>'
   docker compose pull
   docker compose run --rm --no-deps backend node -r dotenv/config build/scripts/migrate-quiz-indexes.js
   docker compose up -d --no-build backend client
   docker compose ps
   curl --fail --silent --show-error http://127.0.0.1:5007/health/ready
   ```

3. Smoke-test start, resume, a retried submit, score and answer review with test accounts before the next class. Deploy the Expo client after the backend so mobile clients can use the authoritative deadline and completed-attempt recovery contract.
4. Retain the current pool sizes unless staging shows a checkout or database capacity problem. Budget per-worker maximum pools across all replicas and allow room for driver monitor connections and other workloads. Two workers at the default maximum can use up to 60 application connections before monitoring connections. Monitor 429, 503, request latency and MongoDB pool saturation during the first scheduled quiz.

## Rollback

Roll back between quizzes using the saved images. Pause the rollout of the Expo release or restore the previous approved release through the existing Expo distribution channel if the client needs rollback.

```bash
export BACKEND_IMAGE='<previous backend image digest>' CLIENT_IMAGE='<previous client image digest>'
docker compose pull
docker compose up -d --no-build backend client
docker compose ps
curl --fail --silent --show-error http://127.0.0.1:5007/health/ready
```

Leave the additive fields and indexes in place during rollback. Existing completed attempts and scores stay available. The previous backend restores its original start, submit and deadline behavior. Only remove the three named indexes after the newer backend is fully off and staging has verified the index-removal procedure. The old backend can ignore the new optional fields.
