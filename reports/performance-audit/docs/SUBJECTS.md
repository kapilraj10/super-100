# Subjects, batches & subject admins

## Model

| Collection | Purpose |
|---|---|
| `subjects` | Physics, Biology… `name, slug, description, thumbnail, order, isActive` |
| `chapters` | `subjectId, title, unit, order` |
| `contents` | `subjectId, chapterId, type: video\|pdf, …` (videos keep the old lesson `_id`) |
| `adminsubjects` | `userId, subjectId` — what a subject admin may manage |
| `courses` (= batch) | + `subjects[]` (many-to-many), `usesSubjects`, `validityDays` |
| `users` | `role`: `admin` (SUPER_ADMIN), `subject_admin`, `user` (STUDENT); `courses[]` + `grantedAt`, `expiresAt` |
| `liveclasses` | + `subjectId`, `chapterId` — audience = every batch containing the subject |

For a subject-based batch, `courseData` / `notes` / `slides` are a **read-only mirror**.
They are rebuilt from the subject content on every change, by `services/subject.service.ts → rebuildCourseMirror`.
The web player, older app builds, progress tracking and Q&A keep reading these fields unchanged.

Access: a student with an active (non-expired) `user.courses` entry for a batch can open every subject of that batch.
Earlier single-subject purchases (`user.subjects`) still unlock their subject.
Selling single subjects is switched off (`ALLOW_SUBJECT_PURCHASE=true` re-enables it).

Permissions are enforced in `middleware/permissions.ts`:
- `requireSuperAdmin` guards everything that isn't subject content.
- `requireSubjectAccess` derives the subject from the stored chapter or content record and returns 403 unless the user manages it.
- Assignments are read from the DB on each request, so removing a subject takes effect immediately.

## Rollout

1. Back up first: `mongodump --uri "$DB_URL" --out backup-before-subjects`
2. Deploy the backend.
3. Run `npm run migrate:subjects -- --dry-run` and read the plan it prints for each course.
4. Run `npm run migrate:subjects`. Each course is verified (every lesson id is still present) and restored automatically if the check fails.
5. Deploy the web client, then ship the app update.
6. To undo: `npm run migrate:subjects -- --rollback`. This restores the original course content from `course_migration_backups`. Content added to migrated subjects after the migration is removed.

The migration creates one subject per (course, subject label), e.g. "Biology" of "Super 100 – CEE".
It never merges content of different courses. To share a subject across batches, tick it in the other batch's Subjects step.

## Automated tests

`npm test` (jest + supertest + in-memory MongoDB; Redis, Zoom and media are mocked)

## Manual test steps

Prep: as super admin, create the subjects Physics and Biology and add one chapter with a video to each.
Create a batch "Super 100 – CEE" with both subjects, price 5000 and validity 365.

**Super admin**
1. The sidebar shows Subjects and Subject Admins.
2. Subjects → each card lists its batches and teachers. Edit, hide, and delete (delete is refused while the subject still has content).
3. Edit the batch → the Subjects step shows the selection. Reorder it and save. The batch page then shows the subjects in that order.
4. Subject Admins → add `bio@…` with Biology only.

**Biology subject admin** (log in as `bio@…`)
1. `/admin` redirects to `/admin/subjects`. The sidebar shows only My Subjects and Live Classes.
2. Only Biology is listed. Add a chapter, upload a video, upload a PDF, reorder, edit, delete: all work.
3. Open `/admin/subjects/<physicsId>` → "You don't have permission". API: `GET /api/v1/admin/subjects/<physicsId>/content` → **403**.
4. `PUT /api/v1/admin/contents/<physicsVideoId>` → **403**. `POST /api/v1/meetings` with Physics `subjectId` → **403**.
5. `/admin/payments`, `/admin/users`, `/admin/courses`, `/admin/subject-admins` redirect away. Their APIs return **403**.
6. Live Classes → schedule a Biology class. Start it: you join as host.
7. Super admin removes Biology from this teacher → the next request from the teacher returns 403.

**Student with batch access** (approve a QR payment for the batch)
1. The course page shows "Subjects in this batch", all unlocked, and "Access until <date>".
2. Subject page → chapters, videos, notes, live classes. A video opens in the player at that lesson. The PDF opens.
3. The app shows the same: Course → Subjects in this batch → subject → video/notes.

**Student without access**
1. The course page shows the subjects with a lock icon, and the CTA is "Enroll Now · Rs. 5000".
2. Subject page → titles only, a lock on each item, and the "Get the batch" banner. API responses contain no `videoUrl` or `file`.
3. `GET /api/v1/get-course-content/<batchId>` → **403**. Joining the subject's live class → **403**.
4. Set this user's `courses[].expiresAt` in the past → same result as no access, plus an "access expired" notice.
