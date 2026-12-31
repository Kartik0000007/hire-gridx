# HireGrid_WebVersion — Database & API Audit (`DATABASE_AND_API_AUDIT.md`)

**Audit Date:** 2026-12-28  
**Scope:** PostgreSQL connection/initialization/migrations (`src/database/`, `migrations/`, `test_init.js`, `scripts/`) and Express 5 API layer (`src/routes/`, `src/middlewares/`, `src/modules/`).

---

## 1. Database Findings

### Finding ID: HG-001 (Database Schema & Boot Failure)

**Title:** Broken `src/database/init.js` & `test_init.js` Syntax/SQL Errors Crash Startup  
**Category:** Database / Backend | **Severity:** P0 | **Confidence:** Confirmed (`node --check` failed)  
**Affected file:** `HireGrid_WebVersion/hire_grid_backend/src/database/init.js:433-478, 536-538, 595-638`; `test_init.js:673`  
**Evidence:**  
- `node --check src/database/init.js` failed with `SyntaxError: Unexpected identifier 'INTO'` at line 447 (`INSERT INTO branches (id, name, code, status, is_general, description, created_by)...`) embedded inside a JS template literal (`v6Tables`).  
- Lines `433–478` contain unsupported PostgreSQL DDL syntax (`ADD CONSTRAINT ... IF NOT EXISTS`).  
- Lines `536–538` attempt to index non-existent `revision_schedule` columns (`day1_due_at`, `day3_due_at`, `day7_due_at`).  
- Lines `595–638` sit outside `initDb()` with raw SQL `--` comments and top-level `await` in a CommonJS module.  
- Schema init omits migrations `v8`–`v15` present in separate files/scripts, while standalone `test_init.js` fails syntax check at line `673` (`SyntaxError: missing ) after argument list`).  
**Recommended solution:** Split schema creation into versioned idempotent SQL migration files managed by a migration runner (`node-pg-migrate` / `knex` / Prisma Migrate) with a `schema_migrations` tracking table, fix `init.js` syntax errors immediately, and validate every SQL file against PostgreSQL 15/16 in CI.

---

### Finding ID: HG-027

**Title:** Fragmented Schema Management, Drift Between `init.js`/`migrations/`/`scripts/`, & Unverified DB Constraints  
**Category:** Database | **Severity:** P1 | **Confidence:** Confirmed  
**Affected file:** `hire_grid_backend/src/database/init.js`, `test_init.js`, `migrations/migration_v8_platform_control.sql`, `migration_v9_platform_control.sql`, `rollback_v8_platform_control.sql`, `rollback_v9_platform_control.sql`, `scripts/drop_useless_tables.js`  
**Evidence:** DDL is scattered across `init.js`, `test_init.js`, ad-hoc SQL files in `migrations/`, and destructive cleanup scripts (`drop_useless_tables.js`), with git commits (`d75e2bb`, `69ecc02`) revealing runtime schema drift between `TIMESTAMP` and `BIGINT` `created_at` column types across environments.  
**Impact:** Deployment environments (`local`, `staging`, Neon `production`) diverge silently, triggering runtime type coercion bugs (such as `new Date(attempt.submitted_at)` producing `Invalid Date` on `BIGINT` strings in `exam-attempts.service.js:701` — `HG-014`).  
**Recommended solution:** Standardize all timestamp columns (`TIMESTAMPTZ` vs `BIGINT` epoch), track migrations in a `schema_migrations` table, and forbid automatic boot-time DDL mutation in production API startup.

---

### Finding ID: HG-040

**Title:** Unverified Database Backups, Local `pg_dump` Assumptions & Missing Slow-Query / Telemetry Instrumentation  
**Category:** Database / DevOps | **Severity:** P2 | **Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/hire_grid_backend/scripts/backup.sh`, `src/config/database.js`  
**Evidence:** `backup.sh` relies on manual local `pg_dump` without automated encryption, offsite replication verification, or restore drills, and backend services lack query-latency histograms or error tracking beyond console logging.  
**Recommended solution:** Leverage Neon point-in-time recovery (PITR) + scheduled encrypted offsite backups (`pg_dump | gpg` to private R2 bucket) with quarterly restore verification tests.

---

## 2. API Architecture & Endpoint Audit Inventory

*(Note: Inventory covers all verified routes observed in repository inspection, test suites, frontend clients, and route files; no live endpoint latency was measured because backend fails startup on `HG-001`.)*

| Endpoint / Module Group | Auth (`authenticate`) | Role Guard (`authorize`) | Confirmed Bugs / Security Flaws |
|---|---|---|---|
| `GET /health`, `GET /ping` | Public | None | Live Vite frontend hits `https://your-backend-domain.onrender.com/health` (`ERR_NAME_NOT_RESOLVED`, `HG-010`). |
| `POST /api/auth/signup`, `/login`, `/send-otp`, `/verify-otp`, `/resend-otp` | Public | None | Brute-force protection relies on single-process in-memory rate limiters (`HG-037`). |
| `POST /api/auth/google` | Public | None | **P0 (`HG-005`):** Client-supplied `platform=app` or `x-platform: app` bypasses device-limit enforcement without verifying `APP_API_KEY`. |
| `POST /api/auth/logout` | Required (`authenticate`) | Any user | **P0 (`HG-005`):** Calls missing `authRepo.incrementTokenVersion(userId)` -> 500 crash; JWT `token_version` verification in `auth.middleware.js:30` is dead code. |
| `GET /api/branches/active` | Public / Optional | None | Live browser calls fail DNS resolution due to `.env` placeholder URL (`HG-010`). |
| `GET/DELETE /api/users*` | Required | `admin` (verified in `rbac_security.test.js` for `DELETE /api/users/:id`) | `AdminUsersTab` deletes non-existent `/scores`, `/purchases`, `/notifications` routes (`HG-018`); `AdminUsersTab:748` allows `"super_admin"` rejected by backend (`HG-017`). |
| `POST /api/device-requests` | Required | Authenticated student | **P0 (`HG-007`):** Trusts client `req.body.status` (allows `'approved'`) and `req.body.userId`. |
| `GET /api/admin_users` | Required | `admin` (403 for student & CM verified in `rbac_security.test.js`) | `authorize("admin")` excludes UI-selectable `"super_admin"` role (`HG-017`). |
| `GET / POST / DELETE /api/admin/revision-questions*` | Required (`router.use(authenticate)`) | **NONE (Missing!)** | **P0 (`HG-008`):** Any authenticated student can read/create/delete admin revision question banks (`api.routes.js:163-165`). |
| `POST /api/revision/start` & `/submit` | Required | Authenticated student | **P0 (`HG-006`):** `startRevisionTest` skips `verifyUserItemAccess()` (paid bypass); `submitRevisionTest` never marks `revision_sessions` used (infinite XP farm). |
| Exam Attempts (`sync`, `submit`, `review`) | Required | Authenticated user | **P0/P1 (`HG-007`, `HG-014`):** `submitExamAttempt` ignores `expires_at` and awards repeated XP deltas; `syncExamAttempt` drops `_question_order`; `review` breaks `new Date(BIGINT_string)`. |
| `GET/POST/DELETE /api/modules*`, `/companies`, `/branches`, `/hierarchy-nodes`, `/placement-missions*`, `/news*`, `/plans*` | Required | `admin` / `content_manager` on writes | **P0 (`HG-009`):** `validateContentManagerPlatformAccess` fails open on `!user` and skips checks when `req.body.platform` omitted (`platformHelper.js:244,271-276`). **P2 (`HG-041`):** Reorder fires N sequential POSTs. |
| Payments (`payments.routes.js`, `payment.service.js`) | Required / Webhook signature | Student / Razorpay | **P1 (`HG-013`):** Frontend allows checkout for `subject`/`topic`/`exam` rejected by `payment.service.js:179` with 400; frontend doesn't invalidate user cache post-payment. |
| `GET /api/realtime/stream` | `router.use(authenticate)` blocks query `?token=` | Authenticated user | **P1/Security (`HG-012`):** `EventSource` fails 401; `usedTickets` blocks JWT reconnects; sets `Access-Control-Allow-Origin: *`. |
| `PUT /api/storage/local-upload` & delete (`storage.routes.js`) | Required | Operator / Auth | **P0 (`HG-004`):** Skipping `fileSize` skips `validateFile()` (Stored XSS `.html`/`.svg`); WebP sig check always false (`length > 8` on 4 bytes); `deleteFile()` lacks path traversal confinement. |
| `POST /api/settings/:id`, `GET /api/security-logs`, `GET /api/audit-logs` | Required | `admin` (`403` for student verified in `rbac_security.test.js`) | `POST /api/settings/:id` & logs require schema validation (`HG-034`). |

---

## 3. Middleware & Validation Assessment

- **Authentication (`auth.middleware.js:28-34`):** Passes `{ algorithm: JWT_ALGORITHM }` instead of `{ algorithms: [JWT_ALGORITHM] }` (`HG-005`); reads `req.user` before assigning `req.user = decoded` (`HG-005`).
- **Validation (`HG-034`):** No declarative request validator (`zod`/`joi`) across routes; inconsistent error envelopes across controllers.
- **Middleware Order (`HG-012`):** Router-wide `router.use(authenticate)` at `api.routes.js:31` accidentally intercepts `/realtime/stream` before SSE query-ticket handling can execute.
