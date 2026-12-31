# 07 — Database & Data Integrity Audit

**Target:** PostgreSQL / Neon Serverless (`hire_grid_backend/src/database/init.js`, `src/database/connection.js`, `migrations/*.sql`, `scripts/backup.sh`, and query callers across `src/modules/*`)  
**Verification Basis:** Static DDL, migration, query, and backup-script inspection (`NOT VERIFIED` against a live PostgreSQL/Neon instance due to audit-only constraint and absent `.env`/local DB).

---

## 1. Schema Inventory (37 Unique Tables, 38 `CREATE TABLE` Statements)

`src/database/init.js` defines **37 unique tables** across `createTablesQuery` and incremental migrations `v1`–`v12` (note: `first_attempts` has **two** `CREATE TABLE IF NOT EXISTS` statements at `init.js:262` and `init.js:354`; additionally, `v1` runs `DROP TABLE IF EXISTS scores, gate_scores, notifications, audit_logs CASCADE`, after which `v7` recreates `notifications` while `audit_logs`, `scores`, and `gate_scores` remain dropped):

| # | Table | Primary Key | Foreign Keys Defined | Platform Col | Notes / Integrity Gaps |
|---|---|---|---|---|---|
| 1 | `users` | `id VARCHAR(255)` | `branch_id -> branches(id) ON DELETE SET NULL` | No | `max_devices` default changes `1` -> `999` in `v9`; missing `college_name`, `university_name`, `graduation_year`, `streak`, `last_exam_attempt_date` |
| 2 | `admin_users` | `id VARCHAR(255)` | None | `allowed_platforms` (`v10`) | Dual-table staff split with `content_managers`; cross-table email uniqueness not enforced |
| 3 | `content_managers` | `id VARCHAR(255)` | None | `allowed_platforms` (`v10`) | Missing `UNIQUE` index in `init.js` `v1` (present only in legacy `config/db.js:385`, though `email UNIQUE` is in base DDL) |
| 4 | `branches` | `id VARCHAR(255)` | None | `platform` (`v9`) | Partial unique index `idx_branches_unique_general` on `is_general = TRUE` |
| 5 | `companies` | `id VARCHAR(255)` | None | `platform` (`v9`) | `created_at` is `BIGINT` (unlike `TIMESTAMP` elsewhere); no cascade cleanup on `content_branch_mappings` |
| 6 | `company_branch_mappings` | `id VARCHAR(255)` | `company_id -> companies`, `branch_id -> branches` (`CASCADE`) | No | Partial unique indexes for `'ALL'` and `'SPECIFIC'`; `branch_id` nullable when `'ALL'` |
| 7 | `content_branch_mappings` | `id VARCHAR(255)` | `branch_id -> branches(id) ON DELETE CASCADE` | No | **Polymorphic `content_id` has no FK** to `modules`/`hierarchy_nodes`; orphan mappings remain when modules/nodes are deleted |
| 8 | `hierarchy_nodes` | `id VARCHAR(255)` | **None** (no self-FK `parent_id`) | `platform` (`v9`) | Deleting a parent branch/subject leaves orphaned child `hierarchy_nodes` and `modules` |
| 9 | `modules` | `id VARCHAR(255)` | `cycle_id -> placement_mission_cycles(id) ON DELETE SET NULL` | `platform` (`v9`) | **No FK on `parent_id` or `branch_id`**; legacy `questions JSONB DEFAULT '[]'` column unused |
| 10 | `questions` | `id VARCHAR(255)` | `module_id -> modules(id) ON DELETE CASCADE` | No | `correct_answer_index` nullable (`INTEGER`); misses `topic`/`sub_topic` columns expected by frontend bulk JSON |
| 11 | `exams` | `id VARCHAR(255)` | None | `platform` (`v9`) | Unlinked from `modules` via FK; `exam_questions.exam_id` has no FK |
| 12 | `exam_questions` | `(exam_id, question_id)` | `question_id -> questions(id) ON DELETE CASCADE` | No | **No FK on `exam_id`** (used with `modules.id` in `exam-attempts.service.js`, not `exams.id`) |
| 13 | `exam_attempts` | `id VARCHAR(255)` | **None** (no FK on `user_id` or `module_id`) | No | Missing `score`, `submitted_at` columns read by `getExamAttemptReview`; no unique active-session index |
| 14 | `first_attempts` | `id VARCHAR(255)` | **None** (no FK on `user_id` or `module_id`) | No | Duplicate `CREATE TABLE` (`init.js:262, 354`); `UNIQUE (user_id, module_id)` |
| 15 | `plans` | `id VARCHAR(255)` | None | `platform` (`v9`) | `learning_content`, `company_modules`, `free_demo_modules` stored as denormalized `JSONB` arrays alongside `plan_mappings` |
| 16 | `plan_mappings` | `id VARCHAR(255)` | `plan_id -> plans`, `company_id -> companies`, `branch_id -> hierarchy_nodes` (`CASCADE`) | No | `savePlan` checks `branch_id` against `hierarchy_nodes` (`general_branch`), NOT `branches` table! |
| 17 | `purchases` | `id VARCHAR(255)` | **None** (`user_id` has no FK) | No | Never inserted into by `plans.service.js` on payment approval (write path missing!) |
| 18 | `payment_requests` | `id VARCHAR(255)` | **None** (`user_id`, `item_id` have no FK) | No | Missing `payment_method`, `payment_proof_url` columns referenced by Web/Mobile UI; no index on `(user_id, status)` |
| 19 | `access_requests` | `id VARCHAR(255)` | **None** (`user_id` has no FK) | No | Missing `user_name`, `user_email`, `item_id`, `item_type`, `item_name` columns sent by frontend |
| 20 | `device_requests` | `id VARCHAR(255)` | **None** (`user_id` has no FK) | No | `created_at` not indexed; no `UNIQUE` constraint preventing duplicate pending requests per `(user_id, device_id)` |
| 21 | `placement_mission_cycles` | `id VARCHAR(255)` | None | `platform` (`v9`) | No partial unique constraint enforcing only one `is_active = TRUE` cycle per platform |
| 22 | `placement_mission_attempts` | `id VARCHAR(255)` | `user_id -> users`, `module_id -> modules`, `cycle_id -> placement_mission_cycles` (`CASCADE`) | No | `UNIQUE (user_id, module_id, cycle_id)` |
| 23 | `leaderboard_snapshots` | `id VARCHAR(255)` | `cycle_id -> placement_mission_cycles`, `user_id -> users` (`CASCADE`) | No | Concurrent recalculations can race `DELETE` + `INSERT` |
| 24 | `leaderboard_job_runs` | `run_date DATE` | None | No | **`run_date DATE` incompatible with scheduler's `"YYYY-MM-DD_AM"` string!** |
| 25 | `revision_modules` | `id VARCHAR(64)` | **None** (`branch_id`, `subject_id`, `topic_id` unlinked) | `platform` (`v9`/`v11`) | Length `VARCHAR(64)` vs `VARCHAR(255)` in `branches`/`hierarchy_nodes` |
| 26 | `user_revision_schedules` | `id VARCHAR(64)` | **None** (`user_id`, `topic_id`, `module_id` unlinked) | No | `UNIQUE (user_id, topic_id)`; statuses `'pending'|'notified'|'completed'` lack `CHECK` constraint |
| 27 | `user_revision_attempts` | `id VARCHAR(64)` | **None** (`user_id`, `revision_module_id` unlinked) | No | No index on `(user_id, attempted_at DESC)` |
| 28 | `notifications` | `id VARCHAR(64)` | **None** (`user_id` unlinked) | No | No `platform` column; news notifications leak across web/app |
| 29 | `news_posts` | `id VARCHAR(64)` | None | `platform` (`'app'`) | `status` lacks `CHECK` constraint |
| 30 | `otps` | `id VARCHAR(255)` | None | No | Plaintext `otp` stored (unlike `login_otps.otp_hash`); missing index on `email` |
| 31 | `login_otps` | `id VARCHAR(255)` | **None** (`user_id` unlinked) | No | Missing index on `(email, used_at, created_at)` |
| 32 | `feedbacks` | `id VARCHAR(255)` | **None** (`user_id` unlinked) | No | No index on `created_at` |
| 33 | `security_logs` | `id VARCHAR(255)` | **None** (`user_id` unlinked) | No | Serves dual duty as security events + audit logs |
| 34 | `settings` | `id VARCHAR(255)` | None | No | Key-value singleton (`'payment'`) |
| 35 | `gate_branches` | `id VARCHAR(255)` | None | No | Legacy/unreferenced by `branches` access system |
| 36 | `gate_papers` | `id VARCHAR(255)` | None | No | Legacy/unreferenced by `modules` |
| 37 | `schema_migrations` | `version VARCHAR(255)` | None | No | Tracks `'v1'`–`'v7'`, `'v10_allowed_platforms'`, `'v9_platform_control'`, `'v11_platform_cleanup_done'`, `'v12_news_posts'`, `'v8_platform_control'` |

---

## 2. Migration & Boot-Time DDL Integrity Issues

### 2.1 Silent Failure Swallowing & Non-Transactional Inline Migrations (`DATA-M4-01`)
- In `src/database/init.js:526-915`, migrations `v2`, `v3`, `v4`, `v5`, `v6`, `v7`, `v9`, `v10`, `v11`, and `v12` are executed inside `try { await pool.query(...); await pool.query("INSERT INTO schema_migrations ..."); } catch (err) { console.error(...); }` **without `BEGIN`/`COMMIT` transactions** and **without rethrowing errors**.
- If a multi-statement migration partially fails, the schema is left half-migrated while `server.js:13` continues booting Express (`await initDb()` does not abort startup on error at `init.js:910-912`).
- **Out-of-order Version Execution**: `v10_allowed_platforms` (`init.js:813`) executes before `v9_platform_control` (`init.js:828`), and `v8_platform_control` only exists in `migrations/migration_v8_platform_control.sql` (not in `init.js`).
- **Silent Behavioral Drift in `v9`**: `init.js:840` executes `ALTER TABLE users ALTER COLUMN max_devices SET DEFAULT 999;`, silently disabling the 1-device limit for all newly created users in `v9` while `createTablesQuery` (`init.js:21`) still declares `max_devices INTEGER DEFAULT 1` and `migration_v9_platform_control.sql` does NOT contain that `ALTER TABLE users` statement!
- **Missing `CHECK` Constraints in `init.js`**: Standalone `migration_v8_platform_control.sql` and `migration_v9_platform_control.sql` add `CHECK (platform IN ('web', 'app', 'both'))` constraints on all 8 tables, whereas `init.js:830-852` (`v9_platform_control`) omits those `CHECK` constraints on fresh databases.

### 2.2 Schema vs. Code Mismatches (`DATA-M4-02`)
1. **`leaderboard_job_runs.run_date` (`init.js:518`, `scheduler.service.js:18-48`)**: Column type is `DATE`, but `scheduler.service.js` passes `'2026-12-26_AM'` -> guaranteed type-cast failure on every cron tick.
2. **`exam_attempts` missing columns (`init.js:306-317`, `exam-attempts.service.js:619-635`)**: `getExamAttemptReview` reads `attempt.submitted_at` and `attempt.score`, neither of which exists in `exam_attempts`.
3. **`access_requests` missing columns (`init.js:169-174`, `AdminAccessRequestsTab.jsx`, `StudentDashboard.jsx:410`)**: `user_name`, `user_email`, `item_id`, `item_type`, `item_name` do not exist in `access_requests`.
4. **`payment_requests` missing columns (`init.js:132-145`, `AdminPaymentRequestsTab.jsx:297`)**: `payment_method` and `payment_proof_url` do not exist in `payment_requests`.
5. **`users` missing columns (`init.js:8-39`, `StudentDashboard.jsx:1049, 1121`)**: `college_name`, `university_name`, `graduation_year`, `streak`, `last_exam_attempt_date` do not exist in `users`.
6. **`modules.repository.js` NULL `module_id` bug (`modules.repository.js:127, 149-165`)**: When creating a module without an explicit `id`, `INSERT INTO modules` uses `m.id || crypto.randomUUID()`, then `questions` insertion uses `m.id` (`undefined` -> `NULL`), creating orphan questions with `module_id = NULL`!
7. **Duplicate `CREATE TABLE first_attempts` (`init.js:262` and `init.js:354`)** and **legacy `config/db.js`** duplicating the entire schema.

---

## 3. Referential Integrity, Deletion Lifecycle & Cascade Gaps

### 3.1 Missing Foreign Keys & Orphaned Child Records (`DATA-M4-03`)
- **Cascades Defined Only Partially**: `questions.module_id`, `plan_mappings`, `company_branch_mappings`, `placement_mission_attempts`, `leaderboard_snapshots`, and `exam_questions.question_id` have `ON DELETE CASCADE`.
- **Missing Cascades / Orphan Generators**:
  - Deleting a `hierarchy_nodes` branch/subject does **not** cascade to child `hierarchy_nodes` (`parent_id` has no self-FK), `modules` (`parent_id` has no FK), or `content_branch_mappings` (`content_id` is polymorphic).
  - Deleting a `company` leaves orphan `modules` (`parent_id`) and orphan `content_branch_mappings` (`content_type = 'module'`).
  - Deleting a `user` leaves orphan rows in `exam_attempts`, `first_attempts`, `purchases`, `payment_requests`, `access_requests`, `device_requests`, `feedbacks`, `user_revision_schedules`, `user_revision_attempts`, `notifications`, `security_logs`, and `login_otps`.
  - Deleting a `branch` cascades `company_branch_mappings` and `content_branch_mappings`, potentially leaving restricted content with **zero** branch mappings—which `queryBuilder.js:90-137` (`OR NOT EXISTS (...)`) then interprets as **visible to ALL branches**, silently exposing restricted content!
  - `saveModules` (`modules.repository.js:149`) runs `DELETE FROM questions WHERE module_id = $1` before re-inserting questions on every module edit—if `exam_questions` references `question_id` with `ON DELETE CASCADE`, editing a module wipes any `exam_questions` overrides unless IDs match and cascades aren't triggered by `DELETE`.

### 3.2 `plan_mappings` Branch Type Collision (`DATA-M4-04`)
- `plan_mappings.branch_id` (`init.js:376`) references `hierarchy_nodes(id)` (learning category `general_branch`), whereas `users.branch_id` (`init.js:658`) references `branches(id)` (academic branch access control). `plans.service.js:200` validates `branchId` against `hierarchy_nodes WHERE type = 'general_branch'`, while `branches.service.js` maps companies/modules to `branches`.

---

## 4. Query Efficiency, N+1 Patterns, Indexes & Pagination

### 4.1 N+1 Query Patterns (`PERF-M4-03`)
1. **`news.service.js:196-205` (`_notifyStudents`)**: Executes one `INSERT INTO notifications` query inside a `for` loop per student (`SELECT id FROM users WHERE role = 'student'`), causing `O(N)` sequential round-trips to Neon on every news publish (and timing out >18s at scale). Should be a single `INSERT INTO notifications (...) SELECT ... FROM users ...`.
2. **`placement-mission.service.js:23-39` (`getMissions`)**: Calls `verifyUserItemAccess(userId, m.id, "module")` inside a `for` loop for every mission module in a cycle (each performing multiple DB lookups if uncached).
3. **`accessChecker.service.js:304-316` (`verifyUserItemAccess`)**: Queries `companies` or `hierarchy_nodes` in a `for (const a of ancestors)` loop to check `is_premium` / `access_type` instead of fetching ancestor attributes in the single `WITH RECURSIVE` CTE already run in `getAncestors()`.
4. **`scheduler.service.js:85` -> `controllers/revisionController.js:480-540` (`processDueRevisions`)**: Iterates over all due schedules executing 1–2 sequential `INSERT`/`UPDATE` queries per due stage.
5. **Recursive Branch Check (`branches.service.js` vs `queryBuilder.js`)**: `getPlatformSqlFilter` for `hierarchy_nodes` and `modules` (`platformHelper.js:55-96`) runs correlated `WITH RECURSIVE anc AS (...)` subqueries per row. Under large `modules`/`hierarchy_nodes` tables, adding a materialized `ancestor_ids` or `effective_platform` column avoids repeated recursive CTE evaluation on every read.

### 4.2 Missing Indexes & Unbounded Queries (`DATA-M4-05`, `PERF-M4-04`)
- **Missing Indexes**:
  - `payment_requests(user_id, status, created_at DESC)`
  - `device_requests(user_id, status, created_at DESC)`
  - `access_requests(user_id, status, created_at DESC)`
  - `otps(email)` and `login_otps(email, used_at, created_at)`
  - `user_revision_attempts(user_id, attempted_at DESC)`
  - `notifications(user_id, is_read, created_at DESC)` (currently only `(user_id)` is indexed)
  - `questions(module_id)` (present), but `first_attempts` only has `(user_id, module_id)`—missing `first_attempts(module_id)` for `misc.service.js:53` `AVG(score) GROUP BY m.id`.
- **Missing Pagination**:
  - `GET /api/users`, `GET /api/modules`, `GET /api/companies`, `GET /api/hierarchy-nodes`, `GET /api/payment-requests`, `GET /api/device-requests`, `GET /api/access-requests`, `GET /api/feedbacks`, `GET /api/news`, and `GET /api/admin/revision-modules` return **unbounded full-table result sets** when called without `limit` (default behavior of every Web admin/student tab and Mobile repository).
  - `getModules()` (`modules.repository.js:35-65`) runs `SELECT module_id, COUNT(*) FROM questions GROUP BY module_id` across the entire `questions` table on every cache miss.

---

## 5. Backup, Restore & Lifecycle Audit (`OPS-M4-01`, `DATA-M4-06`)

Inspecting `hire_grid_backend/scripts/backup.sh:1-48` and `migrations/rollback_v8_*.sql`, `rollback_v9_*.sql`:
1. **Local-Only Ephemeral Storage**: `backup.sh:24` writes `.dump` files to `${HOME}/hiregrid_backups` with no off-site/S3/R2 upload, no encryption, no retention/rotation cleanup, and no scheduled cron/CI trigger. On ephemeral hosts (Render), local backups are wiped on every deploy.
2. **Untested Restore & Secret Handling in CLI Arg**: `backup.sh:13` accepts `DATABASE_URL` as `$1` CLI argument, exposing database credentials in `ps` process listings.
3. **Rollback Risks in `migrations/rollback_v9_platform_control.sql:10-42`**:
   - Executes `UPDATE <table> SET platform = 'both'` across **all rows** in all 8 tables, irreversibly erasing any pre-existing `'web'`/`'app'` platform distinctions rather than restoring prior values; also does not revert `v10_allowed_platforms` or `users.max_devices DEFAULT 999`.
4. **No Soft-Delete / Retention Policy**: `DELETE FROM users`, `DELETE FROM companies`, `DELETE FROM modules` perform immediate hard deletes; `AdminMaintenanceTab.jsx` exposes non-functional UI checkboxes rather than real server-side retention jobs.
