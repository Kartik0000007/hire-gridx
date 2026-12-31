# 01 — Architecture & Repository Inventory

**Audit Scope:** `c:\d drivee data\vibe coding\hiregridx\HireGrid_WebVersion`  
**Audit Mode:** Strict Audit-Only (static source, configuration, schema, and dependency inspection; zero code edits, zero `.env` value reads)  
**Target Roles:** Guest, Student, Content Manager, Super Admin

---

## 1. Product Purpose & Core Business Workflows

**HireGrid / HireGridX** is a multi-client campus placement and engineering exam preparation platform serving engineering students, content managers, and administrators across a **React 19 Web App** (`hire_grid/`), a **Flutter Mobile App** (`HireGridX/`), and a **Node.js / Express 5 + PostgreSQL (Neon)** API backend (`hire_grid_backend/`).

### Core Business Workflows
1. **Identity, Onboarding & Device Enforcement**:
   - Students register with academic branch and semester, sign in via password (or intended Google OAuth / OTP flows), and are bound to a `branch_id` and `allowed_devices` list (`max_devices` enforced on web; bypassed for verified mobile app headers `x-platform: app` + `x-app-key` or `isApp`).
   - Super Admins and Content Managers authenticate via `/admin` (`isAdminLogin: true`) with RBAC (`admin` vs `content_manager`) and platform-scoped permissions (`allowed_platforms`: `all | web | app | both`).
2. **Branch-Gated & Platform-Filtered Content Delivery**:
   - Content entities (`companies`, `branches`, `hierarchy_nodes`, `modules`, `plans`, `revision_modules`, `exams`, `placement_mission_cycles`) carry a `platform` column (`web | app | both`) enforced via `platformMiddleware` + `platformHelper` SQL/ancestor filters.
   - `branches`, `company_branch_mappings`, and `content_branch_mappings` gate visibility to the student's assigned branch (with `General` fallback).
3. **Timed Anti-Cheat Exam Engine & Scoring**:
   - Students start timed assessments (`POST /api/attempts/start`), receive randomized question order (`_question_order`), auto-sync answers & violation counts every 30s (`POST /api/attempts/:id/sync`), and submit (`POST /api/attempts/:id/submit`) for server-side grading, first-attempt XP/score recording (`first_attempts`), and answer review.
4. **Placement Missions & Daily Leaderboard**:
   - Weekly/cycle-based timed competitive exams (`placement_mission_cycles`, `placement_mission_attempts`) gated to premium users, with a background `Asia/Kolkata` scheduler (`scheduler.service.js`) computing `leaderboard_snapshots` every 5 minutes (locked per AM/PM slot in `leaderboard_job_runs`).
5. **Spaced-Repetition Revision Engine**:
   - Completing a topic (`POST /api/revisions/complete-topic`) creates Day 1 / Day 3 / Day 7 schedules (`user_revision_schedules`), generating unseen MCQ revision tests (`POST /api/revisions/start/:topicId`) and notifications (`notifications`).
6. **Manual UPI/QR Monetization & Entitlements**:
   - Administrators configure plans (`plans`) and payment instructions/QR (`settings`). Students pay externally via UPI/bank and submit UTR/transaction proof (`POST /api/payment-requests`). Super Admins approve/reject requests to unlock `has_full_premium`, `active_plan_id`, or `granted_*_access`.
7. **AI-Assisted Question Authoring & Media Storage**:
   - Staff parse raw exam text into LaTeX-formatted MCQs + inline SVG diagrams via Google Gemini (`POST /api/parse-mcq`) and upload question media to Cloudflare R2 (`@aws-sdk/client-s3`) or local disk (`public/uploads`).
8. **Real-Time Synchronization & News**:
   - Backend broadcasts entity changes over SSE (`GET /api/realtime/stream`) with a 200-event circular recovery buffer; mobile students receive published `news_posts` (`GET /api/news/published`).

---

## 2. Complete Repository Inventory

| Directory / Area | Stack / Purpose | Key Files & Module Breakdown |
|---|---|---|
| **Root & CI** | Docs & GitHub Actions | `README.md`, `.gitignore`, `.github/workflows/keep_alive.yml` (14-min cron pinging `${BACKEND_URL}/health`). |
| **`hire_grid/`** | Web Frontend (React 19.2.7, Vite 8.1.1, Tailwind CSS v4.3.2, React Router 7.15.1, Oxlint 1.71.0) | `index.html`, `vite.config.js`, `vercel.json`, `package.json`, `package-lock.json`, `firebase-applet-config.json`, `public/` (favicons & `dark_logo.png`).<br>**Pages (`src/pages/`)**: `student/StudentAuth.jsx`, `student/StudentDashboard.jsx`, `admin/AdminAuth.jsx`, `admin/AdminDashboard.jsx`, `admin/ContentManagerDashboard.jsx`.<br>**Core (`src/`)**: `App.jsx`, `main.jsx`, `ThemeContext.jsx`, `index.css`, `firebase.js` (Firestore-to-REST shim), `auditLogger.js` (no-op stub).<br>**Components (`src/components/`)**: `auth/` (7 files), `common/` (10 files: `ErrorBoundary`, `MathText`, `SvgDiagram`, `DataTable`, `ConfirmDialog`, `Toast`, `Sortable*`, `ThemeToggle`, `DashboardLoader`), `loading/` (2 files), `student/` (12 files), `admin/` (22 tabs/helpers).<br>**Hooks/Lib/Utils**: `hooks/` (`useApiData`, `useDataFetch`, `useExamAntiCheat`, `useFullScreenSecurity`, `useWatermark`), `lib/` (`api.js`, `realtime.js`, `authGuard.js`, `accessControl.js`), `utils/validators.js`. |
| **`hire_grid_backend/`** | REST/SSE API (Node.js CommonJS, Express 5.2.1, `pg` 8.22.0, Helmet 8.3.0, Nodemailer 9.0.3, `@google/genai` 2.11.0, `@aws-sdk/client-s3` 3.1116.0) | **Entry**: `index.js` -> `src/server.js` -> `src/app.js`.<br>**`src/config/`**: `index.js`, `env.js`, `database.js`, `cors.js`, `security.js`.<br>**`src/database/`**: `connection.js`, `init.js` (37 tables + inline migrations `v1`–`v12`).<br>**`src/middlewares/`**: `auth`, `role`, `platform`, `rateLimit`, `cache`, `timeout`, `error`, `notFound`.<br>**`src/routes/`**: `index.js`, `api.routes.js`.<br>**`src/modules/` (15 modules)**: `auth`, `users`, `admin-users`, `branches`, `companies`, `modules`, `plans`, `gate`, `exam-attempts`, `placement-missions`, `revision`, `news`, `parser`, `storage`, `misc`.<br>**`src/services/`**: `accessChecker`, `cache`, `email`, `otp`, `realtime`, `scheduler`, `storage`.<br>**`src/utils/`**: `ApiError`, `ApiResponse`, `asyncHandler`, `helpers`, `platformHelper`, `queryBuilder`.<br>**Legacy Root Folders (coexisting)**: `config/db.js`, `controllers/` (5 files), `middlewares/` (2 files), `routes/` (4 files), `services/` (2 files), `utils/` (4 files).<br>**Ops/Tests/SQL**: `migrations/` (`migration_v8/v9`, `rollback_v8/v9`), `scripts/` (`backup.sh`, diagnostics, `load-test/k6-load-test.js`), `tests/` (5 JS test scripts). |
| **`HireGridX/`** | Mobile Client (Flutter / Dart `>=3.0.0 <4.0.0`, Riverpod 2.5.1, GoRouter 14.2.0, Dio 5.7.0) | **Docs & Config**: `pubspec.yaml`, `pubspec.lock`, `analysis_options.yaml`, `README.md`, `APP_GAP_MATRIX.md`, `WEB_FEATURE_MAP.md`, `FIX_NOTES.md`, native platform folders (`android/`, `ios/`, `web/`, `windows/`, `macos/`, `linux/`).<br>**`lib/core/`**: `router/app_router.dart`, `network/` (`api_config`, `api_failure`, `dio_client`, `realtime_service`), `storage/token_storage.dart`, `device/device_info_service.dart`, `notifications/`, `security/` (5 files), `theme/` (3 files), `constants/` (2 files), `utils/formatters.dart`.<br>**`lib/data/`**: `models/` (9 files), `repositories/app_repositories.dart`, `network/http_repositories.dart`, `mock/mock_data.dart`, `mock/mock_repositories.dart`.<br>**`lib/providers/`**: `app_providers.dart`.<br>**`lib/features/` (14 domains, 27 screens)**: `auth` (4), `common` (2), `companies` (2), `dashboard` (1), `exam` (2), `learning` (2), `missions` (2), `news` (1), `notifications` (1), `onboarding` (1), `plans` (3), `profile` (3), `revision` (1), `settings` (1), `splash` (1), `support` (2).<br>**`lib/shared/widgets/`**: 7 reusable widget files.<br>**`test/`**: 5 test files (`widget_test`, `platform_models_test`, `screen_security_test`, `shell_nav_test`, `notifications_test`). |

---

## 3. High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["React 19 + Vite Web App<br/>(hire_grid / Vercel)<br/>firebase.js REST Shim + api.js + realtime.js"]
        Mobile["Flutter Mobile App<br/>(HireGridX / Android & iOS)<br/>Riverpod + GoRouter + DioClient + SSE"]
    end

    subgraph CI["CI / Ops Automation"]
        GHA["GitHub Actions<br/>keep_alive.yml (*/14 * * * *)<br/>GET /health"]
    end

    subgraph Backend["Node.js + Express 5 Backend (hire_grid_backend / Render)"]
        Entry["index.js -> src/server.js -> src/app.js<br/>Helmet, CORS, Compression, 18s Timeout, platformMiddleware"]
        Routes["src/routes/index.js<br/>/auth | /storage | /placement-mission | /news | api.routes.js"]
        Modules["15 Modular Services<br/>auth, users, branches, companies, modules, plans,<br/>exam-attempts, placement-missions, revision, news, parser, misc"]
        Services["Core Services<br/>accessChecker, cache, email, otp, realtime SSE, storage"]
        Scheduler["scheduler.service.js (5m/1h)<br/>Leaderboard + OTP Cleanup +<br/>Legacy controllers/revisionController.js"]
    end

    subgraph External["Database & Third-Party Services"]
        Neon[("PostgreSQL / Neon Serverless<br/>37 Tables via -pooler + Retry Backoff")]
        R2["Cloudflare R2 (S3 SDK)<br/>or Local Ephemeral public/uploads"]
        Gemini["Google Gemini AI<br/>(@google/genai: gemini-2.5-flash)"]
        SMTP["Gmail SMTP (Nodemailer)<br/>Registration & Login OTPs"]
        GoogleOAuth["Google OAuth2 tokeninfo<br/>(Backend endpoint only; unmounted in UI)"]
    end

    Web -- "HTTPS REST + SSE<br/>x-platform: web" --> Entry
    Mobile -- "HTTPS REST + SSE<br/>x-platform: app + x-app-key" --> Entry
    GHA -- "HTTP GET /health" --> Entry

    Entry --> Routes --> Modules
    Modules --> Services
    Modules --> Neon
    Scheduler --> Neon
    Scheduler -. "legacy cross-boundary import" .-> Modules
    Services --> R2
    Services --> SMTP
    Modules --> Gemini
    Modules -. "POST /api/auth/google" .-> GoogleOAuth
```

---

## 4. Detailed End-to-End Flow (`User → Interface → Application Logic → API → Database → Response`)

### Flow Trace: Student Timed Exam Attempt & Grading
1. **User Action**: Student selects a company assessment or branch module in Web (`StudentDashboard.jsx`) or Mobile (`module_detail_screen.dart` / `company_detail_screen.dart`) and clicks **Start Exam**.
2. **Interface Layer**:
   - Web: `StudentDashboard.jsx` triggers `handleStartModule`, enters fullscreen via `useExamAntiCheat.js`, and shows `ProgressCircuitLoader`.
   - Mobile: `ModuleDetailScreen` invokes `ref.read(examRepositoryProvider).startExam(moduleId)` and navigates to `/exam/:attemptId`.
3. **Application Logic & API Transport**:
   - Web: `hire_grid/src/lib/api.js` (`api.post("/attempts/start", { moduleId })`) attaches `Authorization: Bearer <jwt>`, `x-platform: web`, and runs through a 1-attempt non-idempotent fetch with 3s slow-request event emission.
   - Mobile: `HttpExamRepository.startExam` (`HireGridX/lib/data/network/http_repositories.dart`) calls `DioClient.dio.post('/attempts/start', data: {'moduleId': testId})` with `x-platform: app`, `x-app-key`, and `Authorization: Bearer <jwt>`.
4. **Backend Middleware & Controller**:
   - `src/app.js` applies `helmet`, `corsOptions`, `compression`, `requestTimeout(18000)`, and `platformMiddleware` (sets `req.platform = 'web' | 'app'`, `req.isTrustedApp`, `Vary`).
   - `src/routes/api.routes.js` runs `authenticate` (JWT verification), `apiRateLimiter` (300 req/5m), and `sensitiveActionRateLimiter` (10 req/1m), then delegates to `ExamAttemptsController.startExamAttempt` (`src/modules/exam-attempts/exam-attempts.controller.js:4-14`).
5. **Service & Database**:
   - `ExamAttemptsService.startExamAttempt` (`src/modules/exam-attempts/exam-attempts.service.js:8-119`) calls `checkItemPlatformAccess("modules", ...)` and `verifyUserItemAccess(userId, moduleId, "module", platform)` (`src/services/accessChecker.service.js`) to validate platform & plan/branch entitlements.
   - Queries `modules.time_limit`, checks `exam_attempts` for an active unexpired session, or creates a new UUID attempt with Fisher-Yates shuffled `_question_order` from `exam_questions` / `questions` and inserts into `exam_attempts`.
   - Fetches questions **with `NULL AS "correctAnswerIndex"`** so answers are never leaked to the client during an active exam.
6. **Sync & Submit Response**:
   - Periodic 30s heartbeats hit `POST /api/attempts/:id/sync`, merging `answers` and `violation_count`.
   - On submission (`POST /api/attempts/:id/submit`), `ExamAttemptsService.submitExamAttempt` runs inside a PostgreSQL transaction (`BEGIN ... COMMIT`), grades against `questions.correct_answer_index`, updates `exam_attempts.status = 'submitted'`, inserts immutable `first_attempts` (on first attempt), updates `users.xp` / `users.module_scores`, and returns score, accuracy, XP earned, and `correctAnswers` map.

---

## 5. Missing, Incomplete & Disconnected Features (Confirmed Findings)

| Draft ID | Finding | Evidence |
|---|---|---|
| `ARCH-M2-01` | **Dual Coexisting Backend Trees & Cross-Boundary Legacy Import**: Active modular `src/` architecture coexists with legacy root `controllers/`, `routes/`, `middlewares/`, `services/`, `utils/`, `config/db.js`. `src/services/scheduler.service.js` directly imports `../../controllers/revisionController` (`processDueRevisions`) from the legacy tree instead of `src/modules/revision/`. | `hire_grid_backend/src/services/scheduler.service.js:86`; legacy root dirs `controllers/`, `routes/`, `middlewares/`, `utils/`. |
| `ARCH-M2-02` | **Helmet Security Config Silently Ignored (`undefined` import)**: `src/config/security.js` exports `{ helmetConfig }` (already invoked with `helmet({...})`), while `src/app.js` imports `{ helmetOptions }` (`undefined`) and passes `undefined` to `helmet(helmetOptions)`, bypassing custom CSP (`oauth2.googleapis.com`, `apis.google.com`, `frameAncestors: ['none']`) and `crossOriginResourcePolicy`. | `hire_grid_backend/src/config/security.js:21-23`; `hire_grid_backend/src/app.js:10,25`. |
| `ARCH-M2-03` | **Web Login 2FA OTP Routes Disconnected in Modular Backend**: `StudentAuth.jsx` handles `res.otpRequired` and calls `POST /api/auth/login/verify-otp` and `POST /api/auth/login/resend-otp`. Those routes exist only in legacy `routes/authRoutes.js` (`12-13`), not in active `src/modules/auth/auth.routes.js`, and `src/modules/auth/auth.service.js` never emits `otpRequired`. | `hire_grid/src/pages/student/StudentAuth.jsx:163,202,283`; `hire_grid_backend/routes/authRoutes.js:12-13`; `hire_grid_backend/src/modules/auth/auth.routes.js:1-24`. |
| `ARCH-M2-04` | **Firebase Config & Firestore Compatibility Shim Architecture Mismatch**: `hire_grid/firebase-applet-config.json` stores static AI Studio Firebase credentials (`projectId: steam-terrain-v8gvj`, `apiKey`), while `firebase` SDK is absent from `package.json` and `src/firebase.js` is a 400-line REST + `localStorage` polling shim (`90s` `setInterval` + `localStorage` cache) translating Firestore calls (`doc`, `collection`, `onSnapshot`, `writeBatch`) into `/api/...` calls. | `hire_grid/firebase-applet-config.json:1-10`; `hire_grid/package.json:12-30`; `hire_grid/src/firebase.js:1-400`. |
| `ARCH-M2-05` | **Google OAuth Backend Implemented but Unmounted on Both Clients**: Backend exposes `POST /api/auth/google` (`src/modules/auth/auth.routes.js:14`, `auth.service.js:264-322`), yet Web has 0 occurrences of `/auth/google` and Mobile `pubspec.yaml` lacks any Google Sign-In package. | `hire_grid_backend/src/modules/auth/auth.routes.js:14`; `hire_grid/src/` (`0` matches for `/auth/google`); `HireGridX/pubspec.yaml:1-44`. |
| `ARCH-M2-06` | **Mobile Diagram Rendering Gap (`svg_code` Ignored) + Unused Packages**: Backend parser/DB stores question diagrams in `svg_code` (`parser.service.js:108`, Web `SvgDiagram.jsx`), and `HireGridX/pubspec.yaml` declares `flutter_svg: ^2.0.10+1`, yet `HireGridX/lib/` has `0` occurrences of `svgCode`/`svg_code` or `flutter_svg`. Additionally, `fl_chart`, `percent_indicator`, `connectivity_plus`, `package_info_plus`, and `lucide_icons` in `pubspec.yaml`, plus `@google/genai` in `hire_grid/package.json`, have `0` imports in source. | `HireGridX/pubspec.yaml:16-33`; `HireGridX/lib/` (`0` matches); `hire_grid/package.json:16` (`0` matches in `hire_grid/src/`). |
| `ARCH-M2-07` | **Dead/Stub Endpoints & Unmounted Frontend Modules**: Backend `api.routes.js:153-155` exposes no-op stubs for `/admin/revision-questions` (`GET` empty array, `POST`/`DELETE` no-op); `AdminMaintenanceTab.jsx:142-151` queries dropped/non-existent `scores` & `/gate/scores`; `AdminPremiumAnalyticsTab.jsx`, `useFullScreenSecurity.js`, and `HireGridX` `StorageRepository` (`app_repositories.dart:112`) are unimplemented/unmounted; `auditLogger.js` is an empty no-op stub. | `hire_grid_backend/src/routes/api.routes.js:153-155`; `hire_grid/src/components/admin/AdminMaintenanceTab.jsx:142-151`; `AdminPremiumAnalyticsTab.jsx`; `useFullScreenSecurity.js`; `auditLogger.js:1-4`; `HireGridX/lib/data/repositories/app_repositories.dart:112-114`. |
| `ARCH-M2-08` | **Hardcoded Mock Telemetry in Live Web Views**: `AdminSystemHealthTab.jsx:97-111` injects hardcoded mock activity strings and student names (`"Ishan Mansuri"`, `980`) into the admin health dashboard; `StudentDashboardView.jsx:64-99` uses hardcoded fallback numbers (`testsTaken ?? 3`, `avgScore ?? 1`, `xp || 10`, `"#342"`) and static mock subjects (`Data Structures 75%`, etc.); `ContentManagerDashboard.jsx:95` initializes `questionsCount` to hardcoded `11932`. | `hire_grid/src/components/admin/AdminSystemHealthTab.jsx:97-111`; `hire_grid/src/components/student/StudentDashboardView.jsx:64-99`; `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:95`. |

---

## 6. Complete Environment Variable Names Inventory (Names Only — Zero Values)

> **Compliance Note:** Only variable names and structural discrepancies are listed below. No `.env` files were read and zero secret/config values are included.

### 6.1 Backend (`hire_grid_backend`)
| Variable Name | Service / Role | In `.env.example`? | In `src/config/env.js`? | Referenced Elsewhere / Discrepancy Notes |
|---|---|---|---|---|
| `PORT` | Express HTTP port | Yes | Yes (default `5000`) | — |
| `NODE_ENV` | Runtime environment mode | Yes | Yes (default `development`) | `.env.example` sets `production`; `env.js` defaults `development`. |
| `DATABASE_URL` | Neon PostgreSQL connection string | Yes | Yes | Rewritten to `-pooler.neon.tech` in `src/config/database.js:6-7`. |
| `DB_HOST` | Local Postgres fallback host | Yes | Yes (default `localhost`) | Also in `config/db.js`, `scripts/db_diagnostic.js`, `scripts/test_pool_config.js`. |
| `DB_PORT` | Local Postgres fallback port | Yes | Yes (default `5432`) | Also in `config/db.js`, `scripts/db_diagnostic.js`. |
| `DB_NAME` | Local Postgres fallback database | Yes | Yes (default `hiregrid`) | Also in `config/db.js`, `scripts/db_diagnostic.js`. |
| `DB_USER` | Local Postgres fallback user | Yes | Yes (default `postgres`) | Also in `config/db.js`, `scripts/db_diagnostic.js`. |
| `DB_PASSWORD` | Local Postgres fallback password | Yes | Yes (default `postgres`) | Also in `config/db.js`, `scripts/db_diagnostic.js`. |
| `JWT_SECRET` | JWT signing secret | Yes | Yes (default fallback string) | Also in `controllers/authController.js`, `middlewares/authMiddleware.js`, `routes/storageRoutes.js`, `services/storageService.js`. |
| `JWT_EXPIRE` | JWT token TTL | Yes | Yes (default `7d`) | Also in `controllers/authController.js`. |
| `EMAIL_USER` | Gmail SMTP username | Yes | Yes | Also in `utils/emailService.js`. |
| `EMAIL_PASS` | Gmail SMTP app password | Yes | Yes | Root `README.md:191` erroneously documents `EMAIL_PASSWORD` instead of `EMAIL_PASS`. |
| `CORS_ORIGIN` | Allowed CORS origins (CSV) | Yes | Yes | Merged with `defaultOrigins` in `src/config/cors.js`. |
| `FRONTEND_URL` | Additional allowed CORS origin(s) | **No** | Yes | Undocumented in `.env.example` (`src/config/env.js:17`, `cors.js:16`). |
| `ADMIN_EMAIL` | Seeded Super Admin email | Yes | Yes (hardcoded fallback) | Also in `config/db.js`, `controllers/authController.js`. |
| `ADMIN_PASSWORD` | Seeded Super Admin password | Yes | Yes (hardcoded fallback) | Also in `config/db.js`. |
| `ADMIN_NAME` | Seeded Super Admin display name | Yes | Yes (default `Admin`) | Also in `config/db.js`. |
| `GEMINI_API_KEY` | Google Gemini AI API key | **No** | Yes | Undocumented in `.env.example`; required by `parser.service.js:11`. |
| `STORAGE_PROVIDER` | Media storage backend (`local` \| `s3`) | **No** | Yes (default `local`) | Undocumented in `.env.example`; used in `storage.service.js`. |
| `R2_ACCOUNT_ID` | Cloudflare R2 account ID | **No** | Yes | Undocumented in `.env.example`; used in `storage.service.js`. |
| `R2_ACCESS_KEY_ID` | Cloudflare R2 access key ID | **No** | Yes | Undocumented in `.env.example`; used in `storage.service.js`. |
| `R2_SECRET_ACCESS_KEY` | Cloudflare R2 secret key | **No** | Yes | Undocumented in `.env.example`; used in `storage.service.js`. |
| `R2_BUCKET_NAME` | Cloudflare R2 bucket name | **No** | Yes (default `hiregrid-media`) | Undocumented in `.env.example`; used in `storage.service.js`. |
| `R2_PUBLIC_URL` | Cloudflare R2 public CDN base URL | **No** | Yes | Undocumented in `.env.example`; used in `storage.service.js`. |
| `APP_API_KEY` | Trusted mobile app `x-app-key` secret | **No** | **No** | Read directly via `process.env.APP_API_KEY` in `src/middlewares/platform.middleware.js:52` and `tests/platform_control.test.js:10`; missing from both `.env.example` and `src/config/env.js`. |

### 6.2 Web Frontend (`hire_grid`)
| Variable Name | Mechanism | Usage & Notes |
|---|---|---|
| `VITE_API_URL` | `import.meta.env.VITE_API_URL` | Used in `src/lib/api.js:2` and `src/lib/realtime.js:10`; falls back to `http://localhost:5000` in dev or `https://hiregrid-webversion.onrender.com` in prod. No `hire_grid/.env.example` exists. |
| `DEV` | `import.meta.env.DEV` | Built-in Vite dev-mode flag (`src/lib/api.js:2`, `src/lib/realtime.js:10`). |

### 6.3 Mobile Client (`HireGridX`)
| Variable Name | Mechanism | Usage & Notes |
|---|---|---|
| `API_BASE_URL` | `String.fromEnvironment('API_BASE_URL')` | Build-time `--dart-define` in `lib/core/network/api_config.dart:5`; defaults to `https://hiregrid-webversion.onrender.com/api`. |
| `APP_API_KEY` | `String.fromEnvironment('APP_API_KEY', defaultValue: '')` | Build-time `--dart-define` in `lib/core/network/dio_client.dart:29` and `lib/features/splash/splash_screen.dart:36`. If omitted at build time, `x-app-key` is empty and backend `isTrustedApp` evaluates `false`. |

### 6.4 CI/CD & Load Testing
| Variable Name | Mechanism | Usage & Notes |
|---|---|---|
| `BACKEND_URL` | GitHub Actions `secrets.BACKEND_URL` | `.github/workflows/keep_alive.yml:15`; falls back to `https://hiregrid-backend.onrender.com`, which mismatches client prod URL `hiregrid-webversion.onrender.com`. |
| `TARGET_URL` | k6 `__ENV.TARGET_URL` | `hire_grid_backend/scripts/load-test/k6-load-test.js:19`. |
