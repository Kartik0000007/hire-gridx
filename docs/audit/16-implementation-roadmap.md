# 16 — 7-Phase Implementation Roadmap

**Repository:** `HireGrid_WebVersion/` (`hire_grid/`, `hire_grid_backend/`, `HireGridX/`, `.github/`)  
**Mapped Canonical Issues:** **100 / 100** (`19 P0` · `43 P1` · `36 P2` · `2 P3`) from `14-issue-register.md`

---

> ## ⛔ APPROVAL STOP GATE — DO NOT EXECUTE PHASE 1 WITHOUT EXPLICIT USER APPROVAL
>
> **Audit Mode Active:** Per `ORIGINAL_REQUEST.md` and `SPEC.md`, execution **MUST STOP HERE** prior to Phase 1 implementation. Zero application files in `HireGrid_WebVersion/` have been modified. No code fixes, schema migrations, dependency installs, or live DB operations may proceed until the user explicitly reviews and approves this roadmap.

---

## Roadmap Overview & Effort Summary

| Phase | Focus Area | Canonical Issues Mapped | Priority Mix | Est. Effort |
|---|---|---|---|---|
| **Phase 1** | Critical Security, Auth/RBAC & Data Integrity Blockers | `13` (`SEC-001..008,013,014`, `DATA-001,002`, `OPS-001`) | `10 P0`, `3 P1` | ~4–5 dev-days |
| **Phase 2** | Core Functional & Payment/Exam Workflow Repairs | `14` (`FUNC-001..012`, `SEC-009`, `PROD-001`) | `3 P0`, `10 P1`, `1 P2` | ~7–9 dev-days |
| **Phase 3** | Database Integrity, Migrations & Caching Architecture | `6` (`DATA-003..006`, `PERF-001,002`) | `4 P1`, `2 P2` | ~3–4 dev-days |
| **Phase 4** | Backend API Hardening, Legacy Consolidation & DevOps/CI | `19` (`SEC-011,012,015..020`, `ARCH-001..003,005`, `OPS-002..006`, `QA-002,006`) | `1 P0`, `8 P1`, `10 P2` | ~5–6 dev-days |
| **Phase 5** | Frontend Engineering, UI/UX, Responsive & Accessibility | `31` (`SEC-010`, `ARCH-004,006`, `UI-001..008`, `UX-001..005`, `RESP-001..007`, `A11Y-001..008`) | `4 P0`, `14 P1`, `11 P2`, `2 P3` | ~7–9 dev-days |
| **Phase 6** | Performance Optimization, SEO, Product Parity & Docs | `13` (`PERF-003..007`, `SEO-001..003`, `PROD-002..004`, `DOC-001,002`) | `3 P1`, `10 P2` | ~3–4 dev-days |
| **Phase 7** | QA Automation, Staging Verification & Release Gate | `4` (`QA-001,003,004,005`) + Live Release Dependencies | `1 P0`, `1 P1`, `2 P2` | ~4–5 dev-days + External Pen Test |
| **TOTAL** | **Full Remediation & Release Readiness** | **100 Canonical Issues** | **`19 P0 · 43 P1 · 36 P2 · 2 P3`** | **~33–42 dev-days** |

---

## Phase 1 — Critical Security, Auth/RBAC & Data Integrity Blockers (`P0`)

**Goal:** Eliminate unauthenticated privilege escalation, hardcoded fallback credentials, SQL injection, cache paywall bypasses, broken DB transactions, and missing schema columns before any staging/beta exposure.

| Issue ID | Priority | Key Target Files | Dependencies | Effort | Acceptance Criteria & Regression Checks |
|---|---|---|---|---|---|
| `SEC-001` | `P0` | `auth.routes.js`, `auth.controller.js`, `auth.service.js`, `auth.repository.js` | None | `S` | `POST /api/auth/signup` forces `role = "student"` (rejects `admin`/`content_manager` with `403`); test confirms `admin_users`/`content_managers` cannot be created via public signup. |
| `SEC-002` | `P0` | `src/app.js`, `src/config/security.js`, `src/config/index.js` | None | `S` | Fix `helmetOptions`/`helmetConfig` export mismatch; remove `'unsafe-inline'`/`'unsafe-eval'` from `scriptSrc`; verify response `Content-Security-Policy` & `frame-ancestors 'none'`. |
| `SEC-003` | `P0` | `src/config/env.js`, `auth.middleware.js`, `auth.service.js`, `init.js`, `AdminAuth.jsx` | `OPS-001` | `M` | Remove hardcoded `JWT_SECRET` & admin password fallbacks; fail fast at boot if `JWT_SECRET` missing/`<32` chars; require explicit email + `bcrypt` on admin login. |
| `SEC-004` | `P0` | `cache.middleware.js`, `src/routes/api.routes.js`, `modules.service.js`, `companies.service.js` | None | `S` | Remove `cacheResponse` from per-user/branch-filtered routes (`/modules/:id/questions`, `/modules`, `/companies`, `/hierarchy-nodes`) or key strictly by `userId`/`branchId` + entitlement after auth. |
| `SEC-005` | `P0` | `src/utils/queryBuilder.js`, `modules.repository.js` | None | `M` | Enforce per-table column allowlists on `where_*` & `orderBy`, validate `orderDir` in `["ASC","DESC"]`, return `400` on unknown fields. |
| `SEC-006` | `P0` | `auth.service.js` | Env `GOOGLE_CLIENT_ID` | `S` | Verify Google ID tokens with `google-auth-library` checking `aud`, `iss`, and `email_verified === true`; reject foreign client tokens with `401`. |
| `SEC-007` | `P0` | `platform.middleware.js`, `auth.controller.js`, `auth.service.js`, `dio_client.dart` | `OPS-001` | `M` | Require strict `req.isTrustedApp === true` in `auth.controller.js` (remove `req.platform === "app"` & header bypasses); plan Play Integrity/App Attest upgrade. |
| `SEC-008` | `P0` | `api.routes.js`, `users.service.js`, `users.controller.js`, `misc.service.js`, `plans.service.js`, `exam-attempts.service.js` | None | `L` | Add `authorize()` on `/gate/*`, `/purchases`, `/parse-mcq`; enforce user ownership on `GET /users/:id` & `/purchases`; restrict premium/device updates to `admin`; block prototype keys; gate/retire `POST /scores`. |
| `SEC-013` | `P1` | `src/config/database.js` (and legacy `config/db.js`) | Staging CA check | `S` | Enable `ssl: { rejectUnauthorized: true }` in production with provider CA validation. |
| `SEC-014` | `P1` | `otp.service.js`, `email.service.js`, `auth.service.js`, `auth.repository.js` | None | `M` | Hash all OTPs (`bcrypt`/HMAC + `timingSafeEqual`); block OTP stdout logging in production; return uniform `/verify-otp` errors; require OTP before `email_verified = TRUE`. |
| `DATA-001` | `P0` | `init.js`, `scheduler.service.js`, `modules.repository.js` | `DATA-003` | `L` | Migration `v13` adds missing `exam_attempts`, `access_requests`, `payment_requests`, `users` columns, fixes `leaderboard_job_runs.run_date` type, propagates generated `moduleId` to `questions`, drops duplicate `first_attempts` DDL. |
| `DATA-002` | `P0` | `modules.repository.js`, `plans.service.js`, `branches.service.js`, `exam-attempts.service.js`, `placement-mission.service.js`, `users.repository.js` | None | `M` | Replace `pool.query("BEGIN"|"COMMIT"|"ROLLBACK")` with checked-out `client` + `finally { client.release() }`; add `SELECT ... FOR UPDATE` on attempt submissions & advisory locks on leaderboard recalculation. |
| `OPS-001` | `P1` | `hire_grid_backend/.env.example`, `src/config/env.js`, `hire_grid/.env.example` | None | `S` | Document all 22 backend env vars (including `APP_API_KEY`, `GEMINI_API_KEY`, `FRONTEND_URL`, `STORAGE_PROVIDER`, `R2_*`) and `VITE_API_URL` without secret values. |

**Phase 1 Regression Checks:** Unit/integration RBAC & IDOR tests (`401`/`403` verification), SQL allowlist rejection tests, `cacheResponse` isolation tests, transactional `saveModules`/`savePlan` tests, and boot-failure test when `JWT_SECRET` is absent.

---

## Phase 2 — Core Functional & Payment/Exam Workflow Repairs (`P0` / `P1`)

**Goal:** Restore core monetization, exam persistence/anti-cheat integrity, placement missions, spaced-repetition revision, and authentic non-mock dashboard telemetry across Web, Mobile, and Backend.

| Issue ID | Priority | Key Target Files | Dependencies | Effort | Acceptance Criteria & Regression Checks |
|---|---|---|---|---|---|
| `FUNC-001` | `P0` | `plans.service.js`, `AdminPaymentRequestsTab.jsx`, `http_repositories.dart`, `payment_method_screen.dart`, `subscriptions_history_screen.dart` | `DATA-001`, `DATA-002` | `L` | Transactional `PUT /api/payment-requests/:id` grants entitlements & inserts `purchases` + SSE; add `GET /payment-requests/my` & `DELETE /payment-requests/:id`; Mobile checkout uses real plan/settings & integer `duration`. |
| `FUNC-002` | `P0` | `exam-attempts.service.js`, `modules.service.js`, `StudentDashboard.jsx`, `exam_screen.dart` | `DATA-001`, `DATA-002` | `L` | Save `answers`/`score`/`submitted_at` on submit; guard `/review` to `submitted` only; strip `_` keys in `/sync`; hide `correctAnswerIndex` on retakes; route master sub-tests via `/attempts/start`; remove Mobile `MockData` catch fallback. |
| `FUNC-003` | `P1` | `StudentAuth.jsx`, `auth.routes.js`, `forgot_password_screen.dart`, `otp_verify_screen.dart`, `http_repositories.dart` | `SEC-014` | `M` | Implement `/auth/forgot-password` + `/auth/reset-password`; wire Web & Mobile reset flows; clean dead `/auth/login/*` OTP calls & unrouted `'141099'` `OtpVerifyScreen`. |
| `FUNC-004` | `P1` | `StudentAuth.jsx`, `branch_selection_screen.dart`, `http_repositories.dart`, `accessControl.js`, `accessChecker.service.js`, `StudentCompaniesView.jsx` | `UX-003` | `M` | Persist `branchId` via `PUT /api/users/:id` on Mobile & signup; fetch `/branches/active`; align `accessType: "free"` company rule; display `mod.questionCount`. |
| `FUNC-005` | `P1` | `StudentDashboard.jsx`, `misc.service.js`, `AdminAccessRequestsTab.jsx`, `AdminDashboard.jsx` | `DATA-001`, `UX-002` | `M` | Persist access request item metadata, add `PUT /api/access-requests/:id` with atomic grant, and mount `AdminAccessRequestsTab` in sidebar. |
| `FUNC-006` | `P1` | `placement-mission.service.js`, `http_repositories.dart`, `mission_detail_screen.dart`, `PlacementMissionView.jsx`, `StudentDashboard.jsx` | None | `M` | Include `cycle.platform` in serializer & CM writes; align non-premium grant/submit rules; route Mobile `mis_` attempts to `/placement-mission/attempts/*`; fix Web heartbeat URL & Upgrade prop. |
| `FUNC-007` | `P1` | `src/modules/revision/revision.controller.js`, `scheduler.service.js`, `revision_screen.dart`, `http_repositories.dart`, Web Student UI | `SEC-009`, `ARCH-001` | `L` | Unify `processDueRevisions` into `src/modules/revision/`; include `'notified'` in `todayDue`; route Mobile revision submit to `/revisions/submit`; add Web Student Revision view. |
| `SEC-009` | `P1` | `src/modules/revision/revision.controller.js` | `FUNC-007` | `M` | Strip `correctOption`/`correctAnswerIndex`/`explanation` from `/revisions/start/:topicId` and grade `/revisions/submit` strictly server-side. |
| `FUNC-008` | `P1` | `StudentDashboard.jsx`, `AdminOverviewTab.jsx` | `SEC-007` | `S` | Check `currentDeviceId` against `allowedDevices` array on Web; fix `"Requested Device"` label in `AdminOverviewTab`. |
| `FUNC-009` | `P1` | `admin-users.repository.js`, `AdminRevisionModulesTab.jsx`, `api.js` | None | `S` | Fix missing `$` placeholders in `admin-users.repository.js:89,93`; serialize `{ params }` via `URLSearchParams` in `AdminRevisionModulesTab`/`api.js`. |
| `FUNC-010` | `P1` | `useExamAntiCheat.js`, `useWatermark.js`, `useDataFetch.js` | None | `S` | Remove `keyup` listener via named handler; memoize `triggerWatermarkVisibility`; clean timeouts; abort `AbortController` directly in `useDataFetch` cleanup. |
| `FUNC-011` | `P1` | `hire_grid/src/firebase.js`, `api.js`, `useApiData.js`, `realtime.js` | None | `M` | Fix `invalidateCache` `${userId}:` prefix match, scope caches by `userId`, wire SSE invalidation across all stores, and clear all caches on logout. |
| `FUNC-012` | `P2` | `users.service.js`, `StudentDashboard.jsx`, `http_repositories.dart`, `misc.service.js` | `DATA-001` | `M` | Persist student education fields & server-computed streak; accept `feedbackType \|\| category` in `misc.service.js`. |
| `PROD-001` | `P0` | `StudentDashboardView.jsx`, `ContentManagerDashboard.jsx`, `AdminOverviewTab.jsx`, `AdminSystemHealthTab.jsx`, `AdminMaintenanceTab.jsx` | Backend analytics APIs | `XL` | Eliminate all hardcoded mock subjects, scores, `#342` ranks, fake leaderboards, fake `11932` counts, fake growth curves, and 10 no-op maintenance checkboxes; wire real DB metrics & honest empty states. |

**Phase 2 Regression Checks:** End-to-end automated tests for payment proof -> admin approval -> unlock, exam start/sync/submit/review, master sub-tests, mission & revision flows, and zero hardcoded mock constants in dashboards.

---

## Phase 3 — Database Integrity, Migrations & Caching Architecture (`P1` / `P2`)

**Goal:** Harden schema migrations, referential integrity, query performance, and bounded synchronized caching.

| Issue ID | Priority | Key Target Files | Dependencies | Effort | Acceptance Criteria & Regression Checks |
|---|---|---|---|---|---|
| `DATA-003` | `P1` | `src/database/init.js`, `src/server.js`, `migrations/*.sql` | None | `M` | Wrap migrations in `BEGIN`/`COMMIT`; fail startup on DDL errors; reconcile `CHECK` constraints & `max_devices` default across `init.js` and `migrations/*.sql`. |
| `DATA-004` | `P1` | `src/database/init.js`, `src/utils/queryBuilder.js`, `modules.repository.js` | `DATA-003` | `L` | Clean orphan rows and add missing FKs (`ON DELETE CASCADE`/`SET NULL`); clean polymorphic `content_branch_mappings` on delete; prevent branch deletion from silently exposing restricted items (`'NONE'` vs `'ALL'`). |
| `DATA-005` | `P2` | `src/database/init.js`, `plans.service.js`, `AdminPlansTab.jsx` | `DATA-003` | `M` | Disambiguate `plan_mappings.branch_id` vs `hierarchy_nodes(id)` (`node_id`) with clear validation. |
| `DATA-006` | `P2` | `src/database/init.js` | `DATA-003` | `S` | Add composite indexes on `payment_requests`, `device_requests`, `access_requests`, `otps`, `login_otps`, `user_revision_attempts`, `notifications`, `first_attempts(module_id)`, and `content_branch_mappings`. |
| `PERF-001` | `P1` | `cache.middleware.js`, `cache.service.js`, `branches.service.js`, `api.routes.js` | `SEC-004` | `M` | Replace unbounded `memoryCache` with bounded LRU (`<= 500` entries) + TTL sweep; invalidate route caches on all branch/company/content mapping writes. |
| `PERF-002` | `P1` | `news.service.js`, `placement-mission.service.js`, `accessChecker.service.js`, `modules.repository.js`, `platformHelper.js` | `DATA-006` | `M` | Convert `_notifyStudents` to bulk `INSERT ... SELECT`; batch mission/ancestor checks; avoid full `questions` scan & per-row recursive CTEs. |

**Phase 3 Regression Checks:** Clean migration up/down test on fresh & seeded test DB, `EXPLAIN ANALYZE` verification on hot queries, orphan-free deletion checks, and cache eviction tests on mapping updates.

---

## Phase 4 — Backend API Hardening, Legacy Consolidation & DevOps/CI Foundation (`P1` / `P2`)

**Goal:** Eliminate dual-tree split-brain, harden file uploads/CORS/SSE/mobile transport, fix backup/CI pipelines, and guard destructive test/ops scripts.

| Issue ID | Priority | Key Target Files | Dependencies | Effort | Acceptance Criteria & Regression Checks |
|---|---|---|---|---|---|
| `ARCH-001` | `P1` | `scheduler.service.js`, legacy root `config/`, `controllers/`, `routes/`, `middlewares/`, `services/`, `utils/` | `FUNC-007` | `M` | Port `processDueRevisions` into `src/modules/revision/`; verify single `pg.Pool`; archive/remove legacy root directories. |
| `ARCH-002` | `P1` | `src/database/connection.js`, `timeout.middleware.js` | None | `M` | Remove `msg.includes("read")` retry heuristic; retry safe read queries only; fix `/api/storage/` & `/api/realtime/stream` exclusions + `res.headersSent` guards. |
| `ARCH-003` | `P2` | `placement-mission.repository.js`, `ApiResponse.js`, `asyncHandler.js`, `api.routes.js`, controllers, `auditLogger.js`, `useFullScreenSecurity.js` | None | `M` | Adopt `asyncHandler` + `ApiResponse`, propagate DB read errors cleanly (no `200 []`), remove dead repository methods/stub routes/files. |
| `ARCH-005` | `P2` | `HireGridX/pubspec.yaml`, `auth.routes.js` | `SEC-006` | `S` | Prune 5 unused Flutter packages; either mount Google Sign-In UI cleanly or feature-disable `/api/auth/google`. |
| `SEC-011` | `P1` | `storage.routes.js`, `storage.service.js`, `src/app.js` | `OPS-004` | `M` | Validate MIME + `fileSize` unconditionally; derive extension from verified MIME/magic bytes; enforce `multer` `fileFilter` & `nosniff`. |
| `SEC-012` | `P1` | `AndroidManifest.xml`, `network_security_config.xml` | None | `S` | Disable cleartext HTTP and user CAs in `src/main`; isolate debug overrides to `src/debug`. |
| `SEC-015` | `P2` | `src/config/cors.js`, `realtime.service.js` | None | `S` | Gate `localhost` CORS to non-production, use static `allowedHeaders`, block `*` + credentials, and set validated SSE origin. |
| `SEC-016` | `P2` | `realtime.js`, `realtime_service.dart`, `api.routes.js`, `auth.middleware.js`, `realtime.service.js` | None | `M` | Issue single-use SSE tickets for Web (remove `?token=` JWT in URLs); use `Authorization` header on mobile; cap `connectedClients`. |
| `SEC-017` | `P2` | `hire_grid/vercel.json` | None | `S` | Add HSTS, CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` headers. |
| `SEC-018` | `P2` | `api.js`, `authGuard.js`, `env.js`, `auth.service.js`, `auth.middleware.js` | `SEC-003` | `L` | Short-lived access tokens + `HttpOnly` refresh cookies on Web (revocable refresh on Mobile), `algorithms: ["HS256"]`, `token_version`, `/auth/logout`. |
| `SEC-019` | `P2` | `api.routes.js`, `storage.routes.js`, `env.js`, `error.middleware.js`, controllers | `ARCH-003` | `M` | Add `sensitiveActionRateLimiter` on `/parse-mcq` & `/storage/*`; forward all errors to `errorHandler`; mask 500s in prod. |
| `SEC-020` | `P2` | `hire_grid/package.json`, `firebase-applet-config.json`, lockfiles | `OPS-003` | `S` | Remove unused `@google/genai`, retire stale Firebase config, and enable CI `npm audit`/`flutter pub outdated`. |
| `OPS-002` | `P1` | `.github/workflows/keep_alive.yml` | None | `S` | Require `BACKEND_URL` secret/var aligned with actual prod backend and fail workflow on non-200 `/health`. |
| `OPS-003` | `P1` | `.github/workflows/ci.yml`, `hire_grid_backend/package.json` | `QA-002` | `M` | Add CI workflows for Web (`oxlint`, `vite build`, tests), Backend (`node --check`, `test:unit`, `test:integration`), Mobile (`flutter analyze`, `test`), and CVE audits. |
| `OPS-004` | `P1` | `src/config/env.js`, `storage.service.js` | `OPS-001` | `S` | Require `STORAGE_PROVIDER=s3` (Cloudflare R2) in production; reject ephemeral `"local"` disk in prod. |
| `OPS-005` | `P1` | `scripts/backup.sh`, `migrations/rollback_v9_platform_control.sql` | `DATA-003` | `M` | Automate encrypted off-site backups via env vars + restore verification drill; fix destructive `rollback_v9` and add missing rollback guides. |
| `OPS-006` | `P2` | `src/server.js`, `scheduler.service.js`, `build.gradle.kts` | None | `M` | Drain SSE on shutdown, exit non-zero on `uncaughtException`, add structured logging, optimize Neon scheduler interval, require release keystore + R8 minify. |
| `QA-002` | `P0` | `hire_grid_backend/package.json`, `hire_grid_backend/tests/*` | Isolated test DB | `M` | Split `test:unit` (DB-free) vs `test:integration` (`NODE_ENV=test` + dedicated test-DB guard + `try/finally` cleanup + `pool.end()`). |
| `QA-006` | `P2` | `hire_grid_backend/scripts/*` | None | `S` | Remove obsolete `test_*.js` / `drop_useless_tables.js` or guard destructive scripts behind `--confirm` + non-prod checks. |

**Phase 4 Regression Checks:** Single `pg.Pool` verification, SSE ticket handshake test, upload magic-byte rejection test, `npm run test:unit` offline pass, and CI workflow dry run.

---

## Phase 5 — Frontend Engineering, UI/UX, Responsive & Accessibility Remediation (`P0`–`P3`)

**Goal:** Fix critical visual contrast/theme bugs, mobile/tablet responsive overflows, WCAG 2.2 AA accessibility blockers, XSS rendering, and frontend architectural debt.

| Issue ID | Priority | Key Target Files | Dependencies | Effort | Acceptance Criteria & Regression Checks |
|---|---|---|---|---|---|
| `SEC-010` | `P1` | `SvgDiagram.jsx`, `MathText.jsx`, `parser.service.js` | None | `S` | Sanitize all SVG/Mermaid HTML with `DOMPurify` (`USE_PROFILES: { svg: true }`), set Mermaid `securityLevel: "strict"`, fix/pre-render Circuitikz diagrams. |
| `UI-001` | `P0` | `hire_grid/src/index.css` | None | `M` | Restore standard Tailwind v4 `emerald`/`teal`/`blue`/`slate` scales and move brand colors to dedicated `--color-brand-*` tokens. |
| `UI-002` | `P0` | `HireGridX/lib/core/theme/app_colors.dart`, `stat_widgets.dart`, `dashboard_screen.dart` | None | `S` | Fix `accentYellow` (`#F1F5F9` -> `#D97706`/`#FBBF24`) for `>=4.5:1` / `>=3:1` contrast on Gold/XP/Paid indicators. |
| `UI-003` | `P0` | `HireGridX/lib/shared/widgets/exam_widgets.dart`, `utility_widgets.dart`, `stat_widgets.dart` | None | `S` | Use `context.primaryGreenLight` / `context.tertiarySurface` in dark mode (`>=4.5:1` contrast). |
| `UI-004` | `P1` | 15+ JSX files (`App.jsx`, `DataTable.jsx`, `Skeletons.jsx`, Student & Admin tabs) | `UI-001` | `M` | Replace all 17+ invalid Tailwind shades (`slate-850`, `450`, etc.) with valid tokens. |
| `UI-005` | `P1` | `index.html`, `index.css`, `Skeletons.jsx`, loaders, Student subviews, `PackagePreviewView.jsx`, `PlatformSelector.jsx` | `UI-001` | `M` | Unify light/dark CSS custom properties across boot, loaders, skeletons, onboarding modal, and subviews. |
| `UI-006` | `P2` | `auth.css`, `SecurityIllustration.jsx`, `AdminNewsTab.jsx` | None | `S` | Align `/admin` auth colors and remove shadowed toast in `AdminNewsTab`. |
| `UI-007` | `P2` | `AdminDashboard.jsx`, `StudentHeader.jsx`, `StudentDashboardView.jsx`, `ContentManagerDashboard.jsx`, `StudentProfileView.jsx`, `AdminRevisionModulesTab.jsx` | None | `S` | Remove `"Saumya"`/`"kaju"`/`"test"`/`"Operator"` copy; add missing 7th `<td>` (`PlatformBadge`) in `AdminRevisionModulesTab`. |
| `UI-008` | `P3` | `AuthLayout.jsx`, `AuthBrand.jsx`, `student.css`, `main.dart`, `login_screen.dart` | None | `S` | Remove duplicate auth logo, prune dead `.std-*` CSS, and make mobile `SystemUiOverlayStyle` theme-aware. |
| `UX-001` | `P1` | `StudentHeader.jsx`, `StudentDashboard.jsx`, `AdminDashboard.jsx`, `ContentManagerDashboard.jsx` | None | `M` | Wire global header search bars to live filtering/navigation (or remove dead inputs). |
| `UX-002` | `P1` | `AdminDashboard.jsx`, `ContentManagerDashboard.jsx` | `FUNC-005` | `M` | Fix sub-tab routing and add sidebar links for all 8 unreachable Admin/CM tabs + fix `"Questions"`/`"Announcements"`. |
| `UX-003` | `P1` | `StudentAuth.jsx`, `signup_screen.dart`, `api.routes.js` | `FUNC-004` | `S` | Load active branches dynamically from public endpoint; remove `<a href="/admin">श्री हरिवंश 💚</a>`. |
| `UX-004` | `P2` | `StudentSidebar.jsx`, `StudentProfileView.jsx` | None | `S`–`M` | Align `"Device & Security"` label with actual device/security controls or rename to `"My Profile"`. |
| `UX-005` | `P2` | `StudentDashboard.jsx`, `ContentManagerDashboard.jsx`, `AdminExamsTab.jsx`, `ConfirmDialog.jsx` | `A11Y-001` | `S` | Replace `window.confirm()` on exam submit with `ConfirmDialog`; fix `confirmLabel` -> `confirmText`. |
| `RESP-001` | `P0` | `StudentAuth.jsx`, `auth.css` | None | `S` | Convert 6-box OTP row to `grid-cols-6` responsive sizing (`0` overflow at `320px`–`390px`). |
| `RESP-002` | `P1` | `AdminDashboard.jsx`, `ContentManagerDashboard.jsx` | None | `S` | Replace `w-screen` and fixed `w-64` header search with `w-full overflow-x-hidden` & `flex-1 min-w-0`. |
| `RESP-003` | `P1` | `StudentDashboard.jsx`, `StudentSidebar.jsx` | None | `S` | Align initial `isMobile`/`sidebarOpen` state thresholds to `< 1024` (`lg:`). |
| `RESP-004` | `P2` | `StudentHeader.jsx` | `UX-001` | `S` | Add mobile search trigger `<640px`. |
| `RESP-005` | `P2` | `PlatformSelector.jsx`, `ContentManagerDashboard.jsx` | None | `S` | Wrap `PlatformFilterTabs` on `320px` and unify CM sidebar to `lg:`. |
| `RESP-006` | `P1` | `HireGridX/lib/main.dart`, `exam_screen.dart` | Flutter SDK | `S` | Constrain exam palette bottom sheet height and support responsive landscape orientation. |
| `RESP-007` | `P3` | Admin drawers, `AdminOverviewTab.jsx`, `AdminPlansTab.jsx` | None | `S` | Add mobile padding/stacking breakpoints (`p-5 sm:p-8`, `flex-col sm:flex-row`, `grid-cols-1 sm:grid-cols-2`). |
| `A11Y-001` | `P1` | `ConfirmDialog.jsx`, `StudentDashboard.jsx`, Admin drawer tabs | None | `M` | Build accessible `<AccessibleModal>`/`<AccessibleDrawer>` (`role="dialog"`, `aria-modal`, focus trap, Escape, focus return). |
| `A11Y-002` | `P1` | `PasswordInput.jsx` | None | `S` | Remove `tabIndex={-1}` on password toggle button and add `:focus-visible` style. |
| `A11Y-003` | `P1` | `AuthInput.jsx`, `PasswordInput.jsx`, `StudentAuth.jsx`, `DataTable.jsx`, `Toast.jsx`, `dashboard_screen.dart` | None | `M` | Wire `htmlFor`/`id` and `aria-label` across all form inputs, OTP boxes, table controls, icon buttons, and Flutter `Semantics`. |
| `A11Y-004` | `P1` | `StudentCompaniesView.jsx`, `StudentHierarchyView.jsx`, `StudentDashboardView.jsx`, `DataTable.jsx`, `SortableItem.jsx` | None | `M` | Replace clickable `<div>`/`<th>` handlers with native `<button>` controls and `aria-sort`. |
| `A11Y-005` | `P2` | `AuthBrand.jsx`, `StudentDashboard.jsx`, student subviews | None | `S` | Add `<main>` landmark, route `<h1>`, and sequential `h1 -> h2 -> h3` outline. |
| `A11Y-006` | `P1` | `auth.css`, `StudentAuth.jsx`, `StudentCompaniesView.jsx`, `StudentHierarchyView.jsx` | `UI-001` | `S` | Fix all static `<4.5:1` contrast pairs (`--auth-text-dim`, `--auth-error`, light-mode amber CTAs). |
| `A11Y-007` | `P2` | `index.css`, `auth.css`, `Toast.jsx`, `DataTable.jsx`, loaders | None | `S` | Add global `:focus-visible` rings, `aria-live="polite"`/`role="status"` on toasts, and `prefers-reduced-motion` support. |
| `A11Y-008` | `P2` | `AdminOverviewTab.jsx`, `AdminSettingsTab.jsx`, `AdminPlansTab.jsx`, `Toast.jsx` | None | `S` | Enlarge small icon buttons to `>= 24×24px` (`44×44px` on mobile). |
| `ARCH-004` | `P2` | `AdminBranchesTab.jsx`, `AdminModulesTab.jsx`, `StudentDashboard.jsx`, `AdminPlacementMissionTab.jsx`, `ContentManagerDashboard.jsx`, `AdminUsersTab.jsx`, `firebase.js` | `QA-001` | `XL` | Move `TreeNode` outside render immediately; decompose 1,000–2,677-line monoliths and retire `firebase.js` shim incrementally. |
| `ARCH-006` | `P2` | `api.js`, `authGuard.js`, `App.jsx`, `dio_client.dart`, `app_providers.dart` | None | `M` | Fix base64url JWT decoding, SPA router 401 redirect, dead `BOOTING` branch, OS detection in `dio_client.dart`, and `AsyncNotifier` providers. |

**Phase 5 Regression Checks:** `oxlint` + `vite build`, SVG XSS sanitization tests, Playwright 9-viewport overflow audit (`320px`–`1920px`), `axe-core` WCAG 2.2 AA scan, and keyboard-only modal/exam walkthrough.

---

## Phase 6 — Performance Optimization, SEO, Product Parity & Documentation Sync (`P1` / `P2`)

**Goal:** Optimize bundle sizes/assets/polling, implement public SEO & crawl controls, close mobile feature parity gaps, and reconcile documentation.

| Issue ID | Priority | Key Target Files | Dependencies | Effort | Acceptance Criteria & Regression Checks |
|---|---|---|---|---|---|
| `PERF-003` | `P1` | `vite.config.js`, `SvgDiagram.jsx`, `MathText.jsx`, `StudentDashboard.jsx`, `ContentManagerDashboard.jsx`, `AdminOverviewTab.jsx` | `node_modules` | `M` | Lazy-load `mermaid`, `katex`, student sub-views & `recharts`; tighten `manualChunks` to exact `/node_modules/react/` paths. |
| `PERF-004` | `P2` | `queryBuilder.js`, `users.repository.js`, `misc.service.js`, `companies.service.js` | None | `M` | Enforce default `LIMIT` pagination across list APIs, memoize `companies.created_at` column check at boot, cache `/api/stats`. |
| `PERF-005` | `P2` | `hire_grid/public/dark_logo.png`, `AuthBrand.jsx`, `AuthLayout.jsx` | None | `S` | Replace `459.29 KB` PNG with `<25 KB` WebP/SVG and add explicit `width`/`height`. |
| `PERF-006` | `P2` | `firebase.js`, `StudentDashboard.jsx`, `realtime.js`, `realtime_service.dart` | `SEC-016`, `FUNC-011` | `M` | Pause 90s polling while SSE is active, move `answers` to `useRef` in 30s exam sync, add exponential backoff + jitter on SSE reconnects. |
| `PERF-007` | `P2` | `database.js`, `timeout.middleware.js`, `HireGridX/pubspec.yaml`, `brand_logo.dart`, `text_styles.dart`, `realtime_service.dart`, `dashboard_screen.dart`, `news_screen.dart` | Flutter SDK | `M` | Clean pool `keepAlive` & connect timeout (`5s`); add `cached_network_image`, drop duplicate `Application logo.png`, bundle fonts, scope Riverpod SSE invalidation. |
| `SEO-001` | `P2` | `hire_grid/index.html` | Prod domain | `S` | Add meta description, canonical, OG/Twitter tags, `WebApplication` JSON-LD, `"HireGridX"` title, and route titles. |
| `SEO-002` | `P1` | `hire_grid/public/robots.txt`, `sitemap.xml`, `vercel.json`, `App.jsx` | Prod domain | `S` | Add `robots.txt` & `sitemap.xml`, emit `X-Robots-Tag: noindex, nofollow` on `/admin` & private routes, replace `*` redirect with `NotFound`. |
| `SEO-003` | `P2` | `index.html`, `StudentAuth.jsx`, `AuthBrand.jsx` | `UX-003`, `SEO-001` | `S`–`M` | Promote public hero to `<h1>`, ensure zero `/admin` link in public navbar, and add crawlable public summary. |
| `PROD-002` | `P1` | `HireGridX/lib/data/models/question_model.dart`, `exam_screen.dart`, `exam_result_screen.dart` | Flutter SDK | `M` | Wire `svg_code` field and `flutter_svg` rendering cleanly in mobile exam & result views. |
| `PROD-003` | `P2` | `settings_screen.dart`, `help_support_screen.dart`, `signup_screen.dart`, `AdminDashboard.jsx` | None | `M` | Persist settings switches, implement real clipboard/guide in Support, uncheck T&C by default + policy modal, mount or remove `AdminPremiumAnalyticsTab`. |
| `PROD-004` | `P2` | `hire_grid/src/App.jsx`, `HireGridX/lib/core/router/app_router.dart` | `SEO-002` | `S` | Add dedicated 404 views on Web & Mobile and `/terms`, `/privacy`, `/support` routes on Web. |
| `DOC-001` | `P2` | `HireGrid_WebVersion/README.md`, `hire_grid/README.md` | `OPS-001` | `S` | Sync folder paths, env variable names (`EMAIL_PASS`), and remove broken `KEEP_ALIVE.md` link. |
| `DOC-002` | `P2` | `HireGridX/APP_GAP_MATRIX.md`, `WEB_FEATURE_MAP.md`, `HireGridX/README.md` | Phases 2–6 | `S` | Reconcile mobile/web feature parity docs with actual verified implementation. |

**Phase 6 Regression Checks:** Vite bundle inspection (`vendor-react` & deferred chunks), Lighthouse CI audit, header verification for `X-Robots-Tag`, and doc/link validation.

---

## Phase 7 — Comprehensive QA Automation, Staging Verification & Final Release Readiness Gate

**Goal:** Build full automated test coverage, execute all previously `NOT VERIFIED` runtime checks on an isolated staging environment, and complete mandatory release sign-offs.

| Issue ID | Priority | Key Target Files | Dependencies | Effort | Acceptance Criteria & Regression Checks |
|---|---|---|---|---|---|
| `QA-001` | `P0` | `hire_grid/package.json`, `hire_grid/src/**/*.test.*`, Playwright specs | `OPS-003`, Phases 2–5 | `M` | Add Vitest + Testing Library + Playwright smoke E2E; `npm run lint`, `npm run build`, and `vitest run` pass in CI. |
| `QA-003` | `P1` | `hire_grid_backend/tests/*`, `HireGridX/test/*` | `QA-002`, `QA-004` | `L` | Implement test matrices (`QA-AUTH-01..02`, `QA-RBAC-01`, `QA-EXAM-01`, `QA-PAY-01`, `QA-MISS-01`, `QA-REV-01`, `QA-MOB-01`) covering all core transactions. |
| `QA-004` | `P2` | `HireGridX/test/shell_nav_test.dart`, `widget_test.dart` | Flutter SDK | `S` | Fix typed `GoRoute.path` checks & plugin mocks; verify `flutter analyze && flutter test` pass 100%. |
| `QA-005` | `P2` | `hire_grid_backend/scripts/load-test/k6-load-test.js` | Staging + `k6` | `S` | Parameterize credentials/IDs via `__ENV`, add `x-platform`, cover `/attempts/*` & `/realtime/stream`, benchmark 50–300 VUs (`p95 < 1000ms`, `<5%` error). |

### Phase 7 Mandatory Staging & Release Verification Gates
1. **Isolated Staging Migration & Backup/Restore Drill**: Run `init.js` + `v13` migrations on staging PostgreSQL, execute off-site R2/S3 backup, restore into a clean DB, and verify row/constraint parity.
2. **Live Browser & Accessibility Pass**: Execute Playwright 9-viewport checks (`320px`–`1920px`), Lighthouse Web Vitals, `axe-core` WCAG 2.2 AA scan, and screen-reader traversal on built `dist/`.
3. **Mobile Release Verification**: Execute `flutter analyze`, `flutter test`, and signed/minified release APK/IPA smoke verification with `APP_API_KEY` & HTTPS-only config.
4. **Live Dependency Security Scan**: Run `npm audit --audit-level=high` (Web & Backend) and `flutter pub outdated` in networked CI with zero unmitigated High/Critical advisories.
5. **Independent Live Penetration Testing (Separate Mandatory Release Dependency)**: Commission an independent live penetration test against staging covering auth/OTP, RBAC/IDOR, SQLi, XSS, uploads, CORS/CSP, rate limiting, and mobile API trust prior to production launch.
