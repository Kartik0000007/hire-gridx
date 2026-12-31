# 06 — Backend & API Quality Audit

**Target:** `hire_grid_backend/` (Express `^5.2.1`, PostgreSQL `pg`, Neon Serverless)  
**Static Syntax Check Executed:** `node --check` across all **83** `.js` files under `hire_grid_backend/src/` -> **0 syntax failures** (`npm test` and live runtime checks `NOT VERIFIED` — `node_modules` absent, no local PostgreSQL instance).

---

## 1. Architecture & Dual-Tree Duplication

### 1.1 Split-Brain Between `src/` and Legacy Top-Level Folders (`ARCH-M4-01`)
`hire_grid_backend/index.js:3` redirects to `src/server.js`, which boots `src/app.js` and `src/routes/index.js`. However, the legacy top-level tree (`config/db.js`, `controllers/*`, `middlewares/*`, `routes/*`, `services/*`, `utils/*`) remains in the repository **and is actively imported in production**:
- `src/services/scheduler.service.js:85` imports `const { processDueRevisions } = require("../../controllers/revisionController");`.
- `controllers/revisionController.js:1` imports `const { pool } = require("../config/db");`—instantiating a **second, independent `pg.Pool`** without Neon `-pooler` rewriting (`config/db.js:5-26`), doubling max DB connections (10 + 10) and risking non-pooled Neon connection limits.
- Furthermore, `controllers/revisionController.js` and `src/modules/revision/revision.controller.js` implement **incompatible** spaced-repetition logic and response shapes (see §3.3).

### 1.2 Layering & Separation of Concerns (`ARCH-M4-02`)
- **Mixed Architecture**: `auth`, `users`, `admin-users`, `modules`, and `placement-missions` have `controller -> service -> repository` layers; `branches`, `companies`, `plans`, `gate`, `news`, `parser`, and `misc` execute raw SQL inside services; `revision.controller.js` and `storage.routes.js` execute SQL/business logic directly in the controller/router.
- **Dead Repository Methods**: `src/modules/placement-missions/placement-mission.repository.js:105-190` defines `createAttempt`, `getModuleQuestionsForExam`, `updateAttemptSync`, and `finalizeAttemptSubmission` referencing non-existent columns (`start_time`, `total_time_seconds`, `tab_switch_count`, `suspicious_flags`, `max_score`, `image_url`, `correct_option_index`) while `placement-mission.service.js` executes its own inline SQL instead.

---

## 2. API Contracts, Routing & Authorization Consistency

### 2.1 Inconsistent Response Envelopes & Error Handling (`ARCH-M4-03`)
- `src/utils/ApiResponse.js` and `src/utils/asyncHandler.js` exist, yet **no controller uses them**.
- Response formats vary by module: `{ success: true, modules }`, `{ questions }` (parser), `{ attemptId, questions, ... }` (exam-attempts), `{ success: true, ... }` (users/misc), and `{ error: "..." }` vs `{ success: false, error: "..." }`.
- Controllers (`users`, `admin-users`, `branches`, `companies`, `modules`, `plans`, `gate`, `misc`, `news`, `parser`, `exam-attempts`, `placement-missions`) bypass `next(err)` / `error.middleware.js` in `catch` blocks and manually return `res.status(err.statusCode || 500).json({ error: err.message })`, losing `code`, `retryAfterSeconds`, `attemptsRemaining`, and consistent logging.
- `miscController.getStats` / `getScores` / `getNotifications` / `getPurchases` / `getAuditLogs` swallow DB errors and return HTTP `200` with empty arrays (`[]` or `{}`), masking outages from monitoring and clients.

### 2.2 Missing Route-Level `authorize()` & Ownership Checks (`SEC-M4-01`, `BE-M4-01`)
In `src/routes/api.routes.js`:
- **Public Signup Privilege Escalation (`auth.service.js:24-70`)**: `POST /api/auth/signup` accepts `role` from `req.body` and creates `admin_users` or `content_managers` accounts without authentication.
- **Unrestricted Mutations**:
  - `POST /api/gate/branches` and `POST /api/gate/papers` (`api.routes.js:95, 97`) have **no** `authorize("admin", "content_manager")` check in route or controller—any authenticated student can mutate GATE metadata.
  - `GET /api/purchases` (`api.routes.js:139`, `misc.service.js:169-179`) has no `authorize("admin")` and no `WHERE user_id = $1`, exposing all users' purchase records to any student.
  - `GET /api/users/:id` (`api.routes.js:119`, `users.controller.js:13-23`) lacks an ownership check (`req.user.id === req.params.id` for students), allowing any student to read any user's profile, email, `moduleScores`, and `allowedDevices`.
  - `POST /api/access-requests` (`misc.service.js:158-167`) trusts `req.body.userId` and `req.body.status` rather than deriving `req.user.id` and forcing `'pending'`.
  - `POST /api/payment-requests` (`plans.service.js:258-283`) trusts `userId`, `amount`, `status`, and `duration` from `req.body` instead of `req.user.id`, server plan pricing, and `'pending'`.
- **Dead Stub Endpoints**: `api.routes.js:146-148` mounts `/admin/revision-questions` (`GET`/`POST`/`DELETE`) returning hardcoded `{ success: true }` with no `authorize()` and no persistence.
- **Missing Endpoints Required by Clients**:
  - `POST /api/auth/login/verify-otp`, `POST /api/auth/login/resend-otp` (called by Web `StudentAuth.jsx`)
  - `POST /api/auth/reset-password` (implied by Mobile `ForgotPasswordScreen`)
  - `DELETE /api/payment-requests/:id`, `PUT /api/access-requests/:id`, `DELETE /api/notifications/:id` (called by Web admin tabs)
  - Student-scoped `GET /api/payment-requests/my` (Mobile `getPaymentHistory` hits admin-only `GET /api/payment-requests` -> 403).

### 2.3 Real-Time SSE Authentication Failure (`BE-M4-02`)
- `src/routes/api.routes.js:24` applies `router.use(authenticate)` to all routes, including line 158: `router.get("/realtime/stream", ...)`.
- `src/middlewares/auth.middleware.js:14-19` only inspects `req.headers.authorization`, ignoring `req.query.token`.
- Web `hire_grid/src/lib/realtime.js:21-24` uses browser `EventSource`, which **cannot send custom `Authorization` headers** and passes `?token=<jwt>` in the query string. Every Web SSE connection therefore fails with `401 Access denied` before reaching `handleSseConnection`, triggering an infinite 5-second reconnect loop.

---

## 3. Input Validation, SQL Parameterization & Business Rules

### 3.1 Broken Parameterized SQL & Dynamic Column Interpolation (`BE-M4-03`, `SEC-M4-02`)
- **Syntax Error in Staff Update (`src/modules/admin-users/admin-users.repository.js:88-95`)**:
  ```js
  setClauses.push(`password = ${paramIndex++}`);
  setClauses.push(`allowed_platforms = ${paramIndex++}`);
  ```
  Missing `$` before `${paramIndex++}` produces invalid SQL (`password = 3`, `allowed_platforms = 4`) whenever updating an admin or content manager's password or `allowedPlatforms`.
- **Unvalidated SQL Identifiers (`src/utils/queryBuilder.js:140-185` & `modules.repository.js:240-247`)**:
  - `where_<field>` keys, `orderBy`, and `orderDir` from `req.query` are interpolated directly into SQL (`${dbField} ${sqlOp}`, `${dbField} ${dir}`) without an allowlist of column names or sort directions (`ASC`/`DESC`).
- **Missing Field Validation**: No schema validator (`zod`/`joi`/`express-validator`) is used anywhere; malformed types (e.g., Mobile sending `duration: '3 months'` to `INTEGER` column) cause unhandled PostgreSQL `500` errors.

### 3.2 Exam Scoring, Anti-Cheat & XP Integrity Bugs (`FUNC-M4-11`, `BE-M4-04`)
- **`submitExamAttempt` (`src/modules/exam-attempts/exam-attempts.service.js:353-420`)**:
  - Never saves `finalAnswers`, `score`, `submitted_at`, `_correctCount`, `_score`, or `_xpEarned` back to `exam_attempts` (line 418 only updates `status = 'submitted', last_activity = $1`), breaking `getExamAttemptReview` (lines 620-635) which reads `attempt.submitted_at`, `attempt.score`, and `answers._score`.
  - `getExamAttemptReview` does not check `attempt.status === 'submitted'`, allowing students to fetch all `correctAnswers` while an exam is still `'active'`.
  - `syncExamAttempt` (`line 214`) merges client `answers` without stripping `_`-prefixed internal keys (`_question_order`, `_score`).
  - `submitScoreDirect` (`POST /api/scores`, lines 446-573) allows any student to grade arbitrary answers directly without starting a timed session.
  - `modules.service.js:69-77` returns `correctAnswerIndex` on `GET /modules/:id/questions` whenever `module_scores[id]` exists, spoiling answers on retakes.

### 3.3 Spaced-Repetition Split-Brain & Scheduler Failures (`BE-M4-05`, `BE-M4-06`)
- **`src/modules/revision/revision.controller.js`** (mounted in `api.routes.js`):
  - `startRevisionTest` (lines 433-444) returns `correctOption` and `correctAnswerIndex` to the student upfront and creates no `exam_attempts` record.
  - `submitRevisionTest` (lines 460-528) accepts `score` and `totalQuestions` directly from `req.body` without grading `answers`, ignores `attemptId` (sent by Mobile), and dynamically interpolates `stageCol` (`${updateField} = 'completed'`).
  - `getUserRevisionSchedules` (lines 285-315) only treats `'pending'` and `'due'` as active—ignoring `'notified'` set by `scheduler.service.js` -> `controllers/revisionController.js:495`, causing notified revisions to vanish from `todayDue`.
- **Broken Daily Leaderboard Cron (`src/services/scheduler.service.js:18-48`)**:
  - `dateStr = "${year}-${month}-${day}_${suffix}"` (e.g. `2026-12-26_AM`) is inserted into `leaderboard_job_runs (run_date DATE PRIMARY KEY)`. PostgreSQL rejects `"_AM"`/`"_PM"` as invalid `DATE` syntax on every single scheduled run, and the `catch` block repeats the same invalid `WHERE run_date = $2` query.

---

## 4. Concurrency, Race Conditions, Caching, Timeouts & Retries

### 4.1 Concurrency & Transaction Integrity Defects (`BE-M4-07`, `DATA-M4-02`)
1. **Pool-Level `BEGIN`/`COMMIT` Bug (`modules.repository.js:81, 187, 191` & `plans.service.js:149, 212, 224`)**:
   - Both `saveModules` and `savePlan` execute `await pool.query("BEGIN")` / `"COMMIT"` / `"ROLLBACK"` directly on `pool` instead of checking out a dedicated client via `await pool.connect()`. Under concurrent traffic, queries inside the "transaction" execute on arbitrary connections from the 10-client pool, breaking atomicity and potentially leaving pooled connections stuck in `IDLE IN TRANSACTION`.
2. **Pool Client Leak on `ROLLBACK` Error (`branches.service.js:161-164, 243-246, 307-310, 396-399`)**:
   - `client.release()` is placed inside `try` and `catch` rather than `finally`; if `ROLLBACK` fails, the connection is permanently leaked.
3. **Missing Row Locks on Exam/Mission Submission (`exam-attempts.service.js:235`, `placement-mission.service.js:228`)**:
   - Neither `submitExamAttempt` nor `submitMissionAttempt` uses `SELECT ... FOR UPDATE` when checking `attempt.status`. Simultaneous submit requests both read `status = 'active'`, grade concurrently, and award double XP (`currentXP + xpEarned`).
4. **Non-Transactional Device Approval (`users.repository.js:126-163`)**:
   - `updateDeviceRequestStatus` updates `device_requests` and `users` in separate queries without a transaction or row lock, risking lost updates to `allowed_devices` JSONB.
5. **Async Leaderboard Recalculation Race (`placement-mission.service.js:353-355`)**:
   - `recalculateLeaderboardSnapshots(cycle_id)` fires un-awaited after `COMMIT`; two concurrent mission submissions run `DELETE FROM leaderboard_snapshots ...` + `INSERT` simultaneously without locking, risking duplicate rank rows or empty transient reads.

### 4.2 Dual In-Memory Cache & Cross-User Cache Poisoning (`PERF-M4-01`, `BE-M4-08`)
- **Two Separate Caches Out of Sync**:
  - Route-level `cache.middleware.js` (`memoryCache`) vs. service-level `cache.service.js` (`CacheService`) and `accessChecker.service.js` (`dbCache`).
  - `branches.service.js` calls `cacheService.clear()`, which does **not** clear `cache.middleware.js` (`memoryCache`), so `/companies`, `/modules`, `/hierarchy-nodes`, `/branches`, and `/plans` continue serving stale route responses for up to 30–60s.
  - `invalidateCacheMiddleware("/branches")` only clears keys containing `"/branches"`, missing `/companies` and `/modules` whose contents depend on branch mappings; `PUT /companies/:companyId/branches` and `PUT /content-mappings/*` have no `invalidateCacheMiddleware` at all.
- **Cross-User / Cross-Branch Cache Leak in `cache.middleware.js:15-21`**:
  - `getCacheKey(req)` uses `cache:${platform}:${roleGroup}:${url}` where `roleGroup` is only `"admin" | "student" | "public"` (omitting `userId` and `branchId`).
  - Because `GET /api/companies`, `GET /api/modules`, and `GET /api/hierarchy-nodes` filter results by the authenticated student's `branch_id` and use `cacheResponse(30000)`, Student B (Mechanical) requesting `/api/companies` within 30 seconds receives Student A's (CSE) cached response!
  - Additionally, `cache.middleware.js` (`memoryCache`) has **no maximum size cap or periodic sweep** (unbounded memory growth if query params vary).

### 4.3 Retries, Timeouts & Logging (`BE-M4-09`, `PERF-M4-02`)
- **Unsafe Retry Heuristic (`src/database/connection.js:46, 56`)**:
  - `isDbConnectionError()` matches `msg.includes("read")`, retrying **any** error whose message happens to contain `"read"` (e.g., `"cannot read properties..."`, `"read-only transaction"`), and `pool.query` retries non-idempotent `INSERT`/`UPDATE`/`DELETE` statements on transient errors.
- **Broken Timeout Exclusions & Header Races (`src/middlewares/timeout.middleware.js:11-28`)**:
  - `req.path.startsWith("/storage/upload")` never matches `/api/storage/local-upload` (because `app.use(requestTimeout(18000))` runs at root before `/api`), and `/api/realtime/stream` SSE connections are not excluded.
  - When the 18s timer sends `504`, the underlying async controller is not cancelled and later attempts `res.json(...)`, triggering `ERR_HTTP_HEADERS_SENT` unhandled rejections.
- **Logging & Secrets Hygiene**:
  - Production error logs (`server.js:46-52`, `error.middleware.js:22`) log to `console.error` only without structured JSON logs or correlation IDs; `email.service.js:108, 240` logs raw OTP codes to stdout on SMTP failure (`DEVELOPMENT OTP FALLBACK`) even in `NODE_ENV=production`.
