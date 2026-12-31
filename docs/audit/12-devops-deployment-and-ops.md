# 12 — DevOps, Deployment & Operations Audit

**Audit Scope:** Build/packaging, Vercel/Render/Neon deployment configs, CI/CD pipelines, env documentation, monitoring/logging, health/readiness probes, backup/restore & rollback scripts, hosting/cold-start limits, and support/error pages.  
**Verification Status:** Runtime builds (`vite build`, `flutter build`), live Render/Neon DB execution, and backup script execution are `NOT VERIFIED` in this environment (`hire_grid/node_modules` and `hire_grid_backend/node_modules` absent, npm registry blocked `403 Forbidden`, Flutter SDK not installed, no local/live PostgreSQL instance). All findings below are confirmed by direct inspection of repository configuration and code.

---

## 1. Build & Packaging Audit

### 1.1 Web Frontend (`hire_grid`)
- **Tooling**: Vite `8.1.1` (`hire_grid/vite.config.js`), React `19.2.7`, Tailwind CSS `4.3.2`, Oxlint `1.71.0`.
- **Chunking (`vite.config.js:18-42`)**: Custom `manualChunks` splits `vendor-react`, `vendor-diagrams` (`mermaid`, `cytoscape`, `dagre`), `vendor-katex`, `vendor-charts` (`recharts`), and `vendor-ui` (`lucide-react`, `motion`, `@dnd-kit`). `chunkSizeWarningLimit` is raised to `650` kB.
- **Vercel Deployment (`hire_grid/vercel.json`)**:
  - SPA rewrite `/(.*) -> /index.html` (`lines 2-7`).
  - Immutable 1-year caching on `/assets/(.*)` (`lines 10-16`), 1-day + `stale-while-revalidate` on static media (`lines 18-24`), and `no-cache, no-store, must-revalidate` on `/index.html` (`lines 26-34`).
  - **Gap**: No `buildCommand` / `outputDirectory` or security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) are defined in `vercel.json`.

### 1.2 Backend (`hire_grid_backend`)
- **Packaging (`hire_grid_backend/package.json`)**: CommonJS entrypoint `index.js` -> `src/server.js`. Zero `build` step, zero `lint` script, and no `engines.node` constraint specified.
- **No Container / Render IaC**: No `Dockerfile`, `docker-compose.yml`, or `render.yaml` exists in the repository; Render build/start commands, health check path, and Node version rely on manual dashboard setup.
- **Ephemeral Media Storage Risk (`src/services/storage.service.js:9-33`)**: `STORAGE_PROVIDER` defaults to `"local"`, writing uploaded files to `hire_grid_backend/public/uploads` served via `express.static`. On Render's ephemeral container filesystem, every redeploy or instance restart wipes all locally uploaded question images.

### 1.3 Mobile (`HireGridX`)
- **Android Packaging (`HireGridX/android/app/build.gradle.kts:47-63`)**:
  - Release build type sets `isMinifyEnabled = false` and `isShrinkResources = false` (no R8 shrinking/obfuscation) and falls back to `signingConfigs.getByName("debug")` when `key.properties` is absent.
  - `AndroidManifest.xml:10` and `network_security_config.xml:3` enable `cleartextTrafficPermitted="true"` globally across all domains.
- **Build-Time Defines**: `API_BASE_URL` and `APP_API_KEY` are injected via `--dart-define`. If `APP_API_KEY` is omitted during `flutter build apk`, `DioClient` sends an empty `x-app-key` header and the backend treats mobile logins as untrusted (`isTrustedApp = false`).

---

## 2. Deployment Assumptions, Cold-Start Strategy & Server Lifecycle

### 2.1 Render + Neon Cold-Start Strategy
- **Database Pooling (`src/config/database.js:5-40`)**: Automatically rewrites Neon `DATABASE_URL` hosts from `.neon.tech` to `-pooler.neon.tech`, sets `max: 10`, `idleTimeoutMillis: 15000`, `connectionTimeoutMillis: 20000`, and wraps `pool.query` & `pool.connect` with 3-attempt exponential retry (`300ms`, `700ms`, `1500ms`) for `ECONNRESET`, `ETIMEDOUT`, and Postgres shutdown codes (`57P01`–`57P03`).
  - *Minor code defect*: `keepAlive: true` and `keepAliveInitialDelayMillis: 10000` are duplicated twice in lines 18-21 of `src/config/database.js`.
- **Keep-Alive Workflow (`.github/workflows/keep_alive.yml`)**:
  - Runs every 14 minutes (`*/14 * * * *`) + `workflow_dispatch` to curl `${BACKEND_URL}/health` with `--max-time 15`.
  - **Confirmed URL Mismatch (`OPS-M2-02`)**: `keep_alive.yml:15` defaults `BACKEND_URL` to `https://hiregrid-backend.onrender.com` if `secrets.BACKEND_URL` is unset, whereas both clients (`hire_grid/src/lib/api.js:2`, `hire_grid/src/lib/realtime.js:10`, `HireGridX/lib/core/network/api_config.dart:8`) default production to `https://hiregrid-webversion.onrender.com`. Furthermore, `keep_alive.yml` still exits `0` even when `${STATUS} != 200` (`lines 19-21`), so keep-alive failures never alert maintainers.
- **Root `README.md` Documentation Drift (`DOC-M2-01`)**:
  - `README.md:45` links to `KEEP_ALIVE.md` (`See [KEEP_ALIVE.md](KEEP_ALIVE.md)`), which **does not exist** in the repository.
  - `README.md:83-105` documents an outdated directory tree (`frontend/`, `backend/`, `server.js`) instead of `hire_grid/`, `hire_grid_backend/`, `HireGridX/`, and `src/server.js`.
  - `README.md:191` documents `EMAIL_PASSWORD` instead of `EMAIL_PASS`.

### 2.2 Server Startup, Shutdown & Crash Handling (`src/server.js`)
- **Blocking Schema Boot (`src/server.js:12-23`)**: `startServer()` runs `await initDb()` (executing DDL, `v1`–`v12` checks, and admin seeding) before `app.listen(PORT)`. If the DB is unreachable at boot, `initDb()` catches and logs `"Database initialization failed"` (`init.js:910-912`) and proceeds to start listening anyway — allowing traffic to hit an uninitialized/unreachable DB.
- **Graceful Shutdown & Process Exception Handling (`src/server.js:28-54`)**:
  - `SIGTERM`/`SIGINT` closes `runningServer` then `pool.end()`, though no forced-exit timeout exists if keep-alive SSE connections (`/api/realtime/stream`) prevent `runningServer.close()` from draining (`connectedClients` are never explicitly closed on shutdown).
  - `process.on("uncaughtException", ...)` logs the error and **does not exit**, leaving the Node.js process in an undefined state (`src/server.js:48-50`).
- **In-Memory Stateful Single-Instance Assumption**: `cache.service.js`, `cache.middleware.js`, `rateLimit.middleware.js` (default MemoryStore), and `realtime.service.js` (`connectedClients`, `recentEventsBuffer`) all store state in process memory. Horizontal scaling (>1 Render instance) will cause split-brain SSE streams, stale caches across instances, and multiplied rate limits.

---

## 3. Environment Documentation Audit

- **`.env.example` vs `src/config/env.js` & Codebase (`OPS-M2-01`)**:
  - `hire_grid_backend/.env.example` documents **13** variables (`PORT`, `NODE_ENV`, `DATABASE_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `JWT_EXPIRE`, `EMAIL_USER`, `EMAIL_PASS`, `CORS_ORIGIN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` — 16 lines total).
  - It **omits 8 variables** used in `src/config/env.js`: `FRONTEND_URL`, `GEMINI_API_KEY`, `STORAGE_PROVIDER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`.
  - It **omits `APP_API_KEY`** (also missing from `src/config/env.js`), which is required by `src/middlewares/platform.middleware.js:52` for trusted mobile app verification.
  - `hire_grid/` has **no `.env.example`** documenting `VITE_API_URL`.
- **Unsafe Production Defaults (`src/config/env.js:12,18-19`)**: `JWT_SECRET` defaults to `"default_jwt_secret"` and `ADMIN_EMAIL`/`ADMIN_PASSWORD` default to hardcoded values if omitted, instead of failing fast when `NODE_ENV === "production"`.

---

## 4. CI/CD Gaps

- **Only One Workflow Exists**: `.github/workflows/` contains **only** `keep_alive.yml`.
- **Missing Automated Quality Gates (`OPS-M2-03`)**:
  - No CI workflow runs `hire_grid` linting (`npm run lint`) or production build (`npm run build`).
  - No CI workflow runs `hire_grid_backend` syntax checks or unit/integration tests (note: `hire_grid_backend/package.json` `npm test` bundles 1 pure unit test with 4 DB-mutating scripts!).
  - No CI workflow runs `HireGridX` `flutter analyze` or `flutter test`.
  - No dependency vulnerability scanning (`npm audit` / Dependabot / `flutter pub outdated`) or secret scanning workflow is configured.

---

## 5. Health/Readiness Probes, Monitoring & Logging

### 5.1 Health & Readiness Endpoints (`src/app.js:61-88`)
- `GET /` -> `{ success: true, message: "PostgreSQL Express backend is running." }`
- `GET /health` & `GET /api/health` -> `{ status: "ok", timestamp }` (zero-SQL lightweight liveness probe).
- `GET /ping` & `GET /api/ping` -> `{ status: "pong", timestamp }`.
- `GET /ready` & `GET /api/ready` -> executes `await pool.query("SELECT 1")`, returning `200 { status: "ready", database: "connected" }` or `503 { status: "unready", error: "Database not reachable" }`.
- **Assessment**: Clean separation between liveness (`/health`) and DB readiness (`/ready`), and `src/app.js:46-55` skips perf logging on probe paths. However, `/ready` does not check `initDb()` completion status, Redis/R2/SMTP/Gemini availability, or scheduler health (`leaderboard_job_runs`).

### 5.2 Logging & Monitoring Gaps
- **Unstructured Console Logging**: Backend relies exclusively on `console.log` / `console.warn` / `console.error` across `server.js`, `database.js`, `scheduler.service.js`, and `error.middleware.js` — no structured JSON logger (e.g., `pino`/`winston`), no request correlation IDs, and no external error tracking (Sentry/Datadog/OTel).
- **OTP & Error Leakage (`src/services/email.service.js:110-118,236-243`)**: When Nodemailer SMTP fails, `sendOtpEmail` and `sendLoginOtpEmail` log the plaintext OTP to stdout (`--- DEVELOPMENT OTP FALLBACK ---`) unconditionally (not gated to `NODE_ENV !== 'production'`) AND return `{ success: true, fallback: true }`!
- **Timeout Middleware Misalignment (`src/middlewares/timeout.middleware.js:12`)**: Exempts `/storage/upload` (whereas the mounted route is `/api/storage/local-upload`, and `req.path` includes `/api/storage/local-upload` when mounted at app root) and does **not** exempt `/api/realtime/stream` SSE connections (saved only because SSE calls `res.writeHead(200)` immediately so `res.headersSent` is true when the 18s timer fires).
- **Client Monitoring**: `hire_grid/src/auditLogger.js` is a disabled no-op stub (`return;`); `ErrorBoundary.jsx` logs only to browser `console.error`.

---

## 6. Backup, Restore & Migrations

### 6.1 Backup & Restore (`hire_grid_backend/scripts/backup.sh`)
- Uses `pg_dump --format=custom --no-owner --no-privileges` writing compressed dumps to `~/hiregrid_backups/hiregrid_backup_<timestamp>.dump`, and documents the `pg_restore` command.
- **Operational Gaps (`OPS-M2-04`)**:
  - Backups are purely manual/local (`${HOME}/hiregrid_backups`); there is **no automated backup schedule**, off-site S3/R2 upload, retention/rotation policy, or automated restore verification script.
  - No `restore.sh` or runbook exists for restoring Neon databases or validating row counts after restore (`.gitignore` references `docs/restore_decisions.md` which is gitignored/absent).
  - Media files stored locally under `public/uploads` are not included in `backup.sh`.

### 6.2 Schema Migrations & Rollbacks (`src/database/init.js` + `migrations/`)
- **Dual Migration Mechanism**: `init.js` runs inline imperative migrations (`v1`–`v12`) on every server boot, while `migrations/` holds standalone SQL files (`migration_v8_platform_control.sql`, `migration_v9_platform_control.sql`, `rollback_v8_platform_control.sql`, `rollback_v9_platform_control.sql`).
- **Discrepancies**:
  - `init.js` runs `v9_platform_control`, `v10_allowed_platforms`, `v11_platform_cleanup_done`, `v12_news_posts`, skipping standalone `v8` (which defaulted `platform` to `'both'`), whereas `v9` in `migrations/migration_v9_platform_control.sql` executes `UPDATE <table> SET platform = 'web'` across all 8 tables (potentially overwriting `'app'`/`'both'` rows if manually re-run!), while `init.js` `v9` omits the unconditional `UPDATE` and instead sets column defaults to `'web'` and `users.max_devices` default to `999`.
  - Only `v8` and `v9` have rollback SQL scripts; `v1`–`v7` and `v10`–`v12` have **no rollback scripts**.
  - `scripts/drop_useless_tables.js` manually drops `scores`, `gate_scores`, `notifications`, `audit_logs` (note: `notifications` was later recreated in `v7` of `init.js`!).

---

## 7. Hosting, Free-Tier Cost & Cold-Start Limits

- **Render Free Tier**: Spins down after 15 minutes of inactivity (~30–60s cold start); ephemeral disk wipes `public/uploads`; 30s hard HTTP request timeout (backend guards at 18s).
- **Neon Free Tier**: Auto-suspends compute after 5 minutes of inactivity; connection count & compute-hour caps apply. Note that running `scheduler.service.js` every 5 minutes (`setInterval(..., 5 * 60 * 1000)`) plus `keep_alive.yml` every 14 minutes keeps Render awake 24/7 (~720 hrs/month, near Render's 750 free instance-hours/month limit for a single service) and **prevents Neon compute from auto-suspending** (every 5-min scheduler tick runs DB queries on `leaderboard_job_runs` and `user_revision_schedules`), which can exhaust Neon free-tier monthly compute hours!
- **Frontend Polling Overhead**: `hire_grid/src/firebase.js` `onSnapshot` polls every `90s` per active listener in addition to SSE (`/api/realtime/stream`).

---

## 8. Support & Error Pages Audit

| Surface | Observed Behavior | Gap |
|---|---|---|
| **Web Unknown Routes (`hire_grid/src/App.jsx:164`)** | `<Route path="*" element={<Navigate to="/" replace />} />` | No dedicated 404 Not Found page; broken/mistyped URLs silently redirect to `/` (`StudentAuth` or dashboard). |
| **Web Runtime Crash (`ErrorBoundary.jsx`)** | Custom dark recovery UI with `Home` / `Reload` buttons + chunk-reload guard. | Good UX, though errors are not reported to any telemetry backend. |
| **Web Offline (`App.jsx:103-134`)** | Fullscreen `"No Internet Connection"` overlay with Retry button. | Functional. |
| **Web Support / Legal / Password Reset** | Only authenticated `StudentFeedbackView` exists; `"Forgot Password?"` in `StudentAuth.jsx:623` is a dead `<span>`; zero `/terms`, `/privacy`, `/help`, or `/status` routes. | Missing public support, legal, and password recovery pages. |
| **Backend 404 & 500 (`notFound.middleware.js`, `error.middleware.js`)** | JSON `{ error: "Route not found..." }` and `{ success: false, error, code }` (stack trace hidden outside `development`). | Consistent JSON error contract. |
| **Mobile Support (`HelpSupportScreen`, `app_router.dart`)** | `HelpSupportScreen` has FAQ bottom sheet and feedback link, but `"Student Guide"` is an empty `onTap: () {}` callback and `"Contact Us"` fakes copying email without invoking `Clipboard.setData`. No GoRouter `errorBuilder` is configured in `app_router.dart`. | Dead support action & missing router 404 screen. |

---

## 9. Confirmed OPS & DOC Draft Issues Summary

| Draft ID | Priority | Summary |
|---|---|---|
| `OPS-M2-01` | P1 | `.env.example` omits 9 backend env vars (`APP_API_KEY`, `FRONTEND_URL`, `GEMINI_API_KEY`, `STORAGE_PROVIDER`, `R2_*`); `hire_grid/` lacks `.env.example`; `env.js` uses unsafe production fallback defaults. |
| `OPS-M2-02` | P1 | `.github/workflows/keep_alive.yml` fallback `BACKEND_URL` (`hiregrid-backend.onrender.com`) mismatches client production URL (`hiregrid-webversion.onrender.com`) and ignores non-200 failures. |
| `OPS-M2-03` | P1 | Zero CI/CD pipelines for lint, build, or tests across Web, Backend, and Mobile (`npm test` mixes unit & DB-mutating scripts). |
| `OPS-M2-04` | P2 | `scripts/backup.sh` stores local-only dumps with no automation, off-site replication, restore script, or media backup; `v1`–`v7`, `v10`–`v12` lack rollback SQL; `init.js` vs `migrations/migration_v9` diverge. |
| `OPS-M2-05` | P1 | Default `STORAGE_PROVIDER=local` writes uploads to Render ephemeral disk (`public/uploads`), risking permanent media loss on redeploy. |
| `OPS-M2-06` | P2 | Unstructured console logging, `uncaughtException` does not exit process, `email.service.js` logs OTPs to stdout and returns `success: true` on SMTP failure, and 5-minute DB scheduler risks exhausting Neon free-tier compute hours. |
| `DOC-M2-01` | P2 | Root `README.md` references non-existent `KEEP_ALIVE.md`, outdated `frontend/`/`backend/` paths, and wrong `EMAIL_PASSWORD` env name; `hire_grid/README.md` is stock Vite template. |
