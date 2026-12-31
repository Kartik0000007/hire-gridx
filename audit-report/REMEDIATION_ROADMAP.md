# HireGrid_WebVersion — Prioritized Remediation Roadmap (`REMEDIATION_ROADMAP.md`)

**Audit Date:** 2026-12-28  
**Goal:** Sequenced, dependency-aware engineering plan to resolve all 47 findings (`11 P0`, `18 P1`, `12 P2`, `6 P3`) safely before production launch.

---

## Stage 0 — Emergency Compilation & Boot Recovery (Unblocks All Testing)

1. **`HG-001` (Backend Boot):** Fix syntax error at `src/database/init.js:447`, remove embedded JS/unsupported `ADD CONSTRAINT IF NOT EXISTS`, remove top-level `await`, fix `revision_schedule` index columns (`536-538`), consolidate `v8–v15` SQL migrations into a tracked migration directory, and repair `test_init.js:673`.
2. **`HG-002` (Frontend Build):** Fix parse errors in `StudentDashboardView.jsx:196`, `AdminMaintenanceTab.jsx:217`, and `AdminSystemHealthTab.jsx:101` so `npx oxlint` errors drop to `0` and `npx vite build` emits clean production assets.
3. **`HG-010` (Env URL) & `HG-011` (CI/Deployment Config):** Replace placeholder `VITE_API_URL` in local/CI environments; fix or delete invalid root `vercel.json` / duplicate-key `vite.config.js`; move working CI pipelines into `HireGrid_WebVersion/.github/workflows/` and remove all `|| echo` failure masks.

*Stage 0 Verification Gate:* `node --check src/**/*.js`, `npx vite build`, and `node index.js` (against disposable local/test DB) all pass with exit code `0`.

---

## Stage 1 — P0 Security Patching (Fix Before Any External Access)

*Depends on Stage 0 backend boot & frontend build.*

1. **`HG-003` (Stored XSS):** Wrap `SvgDiagram.jsx:136` with strict `DOMPurify.sanitize(...)`; switch `MathText.jsx:14` to `securityLevel: "strict"` + `DOMPurify` on Mermaid SVG output.
2. **`HG-004` (Upload Security):** Unconditionally enforce `validateFile()` on actual buffer size `req.body.length` in `storage.routes.js:52`; fix WebP 12-byte magic signature check in `storage.service.js`; enforce canonical directory confinement in `deleteFile()`; serve user uploads from isolated CDN/R2 with `nosniff`.
3. **`HG-005` (Auth & Session Control):** Fix `algorithm` -> `algorithms: [JWT_ALGORITHM]` (`auth.middleware.js:28`); fix pre-assignment `req.user` check & include `token_version` in `generateToken` + DB check; implement `authRepo.incrementTokenVersion(userId)` for `logout()`; require `req.isTrustedApp === true` (constant-time `APP_API_KEY` check) instead of client header `platform === "app"` (`auth.service.js:284`).
4. **`HG-006`, `HG-007`, `HG-008`, `HG-009` (RBAC & Anti-Cheating):**
   - Add `authorize("admin", "content_manager")` to `/admin/revision-questions*` (`api.routes.js:163-165`).
   - Add `verifyUserItemAccess()` to `startRevisionTest` and atomic `WHERE status='active'` transition in `submitRevisionTest`.
   - Enforce server-side `userId = req.user.id` and `status = 'pending'` in `createDeviceRequest`; reject expired exam submissions (`expires_at < Date.now()`) and grant only incremental XP delta.
   - Make `validateContentManagerPlatformAccess` fail closed (`!user` -> `403`, omitted `platform` -> `"both"`).
5. **`HG-010` (Token Storage):** Migrate auth transport from `localStorage` bearer JWTs to `HttpOnly; Secure; SameSite=Strict` cookies (plus CSRF tokens / rotating short-lived tokens).

*Stage 1 Verification Gate:* Expand `rbac_security.test.js` & `cm_rbac_platform.test.js` and add Jest/Supertest exploit tests confirming `401`/`403`/`400`/`409` on every P0 attack vector.

---

## Stage 2 — P1 Core Functional, Payment, Data & Privacy Fixes

1. **`HG-012` (SSE):** Replace header-only `authenticate` on `/realtime/stream` with short-lived single-use opaque stream tickets, stop blacklisting login JWTs in `usedTickets`, and enforce `CORS_ORIGIN` allowlist (no `*`).
2. **`HG-013` (Payments):** Align supported purchasable types between `PackagePreviewView` and `payment.service.js:179`, and invalidate `/users/me` + access caches immediately after payment confirmation.
3. **`HG-014` (Exam Sync/Review):** Preserve `_question_order` in `syncExamAttempt`; enforce submitted-only review and coerce `BIGINT` epoch strings (`Number(attempt.submitted_at)`) safely.
4. **`HG-015`, `HG-016`, `HG-017`, `HG-018`, `HG-019`, `HG-020`, `HG-021`, `HG-022`, `HG-028` (Frontend Bugs & Mock Data):**
   - Fix `AdminAuth.jsx` submit loading lock (`setLoading(false)` / move after validation).
   - Resolve `/student-dashboard` `Maximum update depth exceeded` redirect loop.
   - Remove nonexistent `"super_admin"` option (`AdminUsersTab.jsx:748`) or implement full backend/UI support.
   - Remove hardcoded `"saumya14@gmail.com"`, wire/remove `searchQuery` & `StudentHeader` search, mount unreachable admin tabs, replace nonexistent `/scores`, `/purchases`, `/notifications` deletes, replace synthetic dashboard metrics with real DB aggregations, fix `StudentDashboard.jsx` (`syncUserTheme`, streak ISO vs `en-CA`, `handleFinishTest(false)`), fix `StudentDashboardView.jsx` (`goal`/Daily Revision/`lb.score`/Review handlers), fix `AdminPlansTab.jsx` (`title` & duplicate calls), and bind `AuthLayout` online indicator to real `/health` status.
5. **`HG-023` & `HG-024` & `HG-025` & `HG-027` (Supply Chain, Firebase, Storage, Migrations):**
   - Uninstall `razorpay` from `hire_grid/package.json`; upgrade `multer >= 2.3.0`, `mermaid >= 11.16.1`, `react-router-dom >= 7.18.5+`, and latest `nodemailer`; run full `npm audit`.
   - Lock down Firebase Firestore rules and remove legacy Firestore code paths (`StudentDashboard`, `AdminModulesTab`, `firebase.js`).
   - Require `STORAGE_PROVIDER=s3` in production and unify timestamp types/migrations (`HG-027`).
6. **`HG-026` (QA Suites) & `HG-029` (Privacy/Legal):**
   - Implement Jest/Supertest backend tests (isolated test DB) + Vitest/Playwright frontend tests.
   - Publish Privacy Policy, Terms & Conditions, consent checkboxes, and cascaded account-deletion endpoint (reviewed with legal counsel).

*Stage 2 Verification Gate:* End-to-end Playwright suite covering Student signup/login/exam/revision/payment and Admin/CM management workflows against staging PostgreSQL + R2.

---

## Stage 3 — P2 Accessibility, Performance, SEO & Architecture Cleanup

1. **`HG-030` & `HG-031` (WCAG 2.2 AA & UI Polish):** Link `<label htmlFor>` via `useId()`, make password toggle keyboard-focusable, fix dim text contrast (`>= 4.5:1`), add modal focus traps/`aria-modal`, remove duplicate `/admin` logo, wrap mobile footer, and theme loading skeletons.
2. **`HG-032` (SEO):** Add `<meta name="description">`, Open Graph/Twitter cards, canonical URLs, `robots.txt`, `sitemap.xml`, and real 404 route handling.
3. **`HG-033`, `HG-034`, `HG-035`, `HG-036`, `HG-037`, `HG-038`, `HG-039`, `HG-040`, `HG-041`:** Remove legacy root backend folders (`controllers/`, `routes/`, etc.), add `zod` schema validation, modularize >1,000-line React views (`useCallback` hook cleanup, isolate 1s exam timer), add bulk reorder endpoint, adopt Redis for horizontal scaling if needed, enforce mobile `APP_API_KEY` parity, and set up encrypted offsite backups + Sentry monitoring.

*Stage 3 Verification Gate:* Playwright axe/a11y checks (`0` unlabeled inputs, contrast pass), SEO meta verification, and staging load test via repaired `k6-load-test.js`.

---

## Stage 4 — P3 Hygiene & Visual Consistency

1. **`HG-044` & `HG-047`:** Replace undefined `*50` Tailwind classes (`650`, `850`, `450`, `350`) with valid scale tokens and separate brand tokens from Tailwind `blue-*`/`teal-*` defaults.
2. **`HG-042`, `HG-043`, `HG-045`, `HG-046`:** Resolve all 195 `oxlint` warnings (`--deny-warnings`), unify product branding, archive ops scripts safely, and optimize font loading (`font-display: swap`).
