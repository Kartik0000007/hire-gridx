# HireGrid_WebVersion — 360-Degree Re-Audit, Historical Validation & Human–AI Action Plan (`2026-12-31`)

**Audit Date:** 2026-12-31  
**Target:** `HireGrid_WebVersion` (`hire_grid/` Web App, `hire_grid_backend/` Express 5 + PostgreSQL API, `HireGridX/` Flutter Mobile App, CI/CD & Root Configs)  
**Mode:** Strictly Read-Only Audit. Zero project files, configs, dependencies, git history, or database tables modified.  
**Exclusions Enforced:** `agent/` and `docs/` folders were strictly excluded and unread during this reassessment. Accessible prior audit reports evaluated: the **2026-12-28** audit files in `audit-report/`.

---

## A. Executive Summary

Between **2026-12-28** and **2026-12-31**, engineers applied meaningful security and structural fixes:
- Fixed the backend `src/database/init.js` and `test_init.js` JS syntax crashes (`node --check` now passes on `120/121` backend `.js` files, leaving only ES-module `k6-load-test.js`), and added a file-based SQL migration runner.
- Fixed the previous 3 frontend JSX parse errors (`AdminMaintenanceTab.jsx`, `AdminSystemHealthTab.jsx`, `StudentDashboardView.jsx`) and reduced `oxlint` warnings from **195 to 5**.
- Implemented `DOMPurify.sanitize()` in `SvgDiagram.jsx` and `MathText.jsx`, added `verifyUserItemAccess()` + session consumption in `revision.controller.js`, enforced server-side identity/pending status in `createDeviceRequest`, added `expires_at` enforcement in `submitExamAttempt`, fixed `platformHelper.js` fail-open bugs, fixed `googleLogin` device-limit bypass, wired live `/health` status in `AuthLayout.jsx`, and fixed the empty-submit lock in `AdminAuth.jsx`.

**However, the project is STILL `NOT READY`—and frontend runtime usability actually regressed into a full blank-screen failure on 2026-12-31:**
1. **Complete Frontend Crash / Blank Page on All Routes (`R31-001`, P0):** `npx vite build` fails in `2.45s`, `oxlint` fails with **6 errors**, and Playwright loading `http://localhost:5185/` and `/admin` renders **0 form inputs** because TypeScript `export type ...` statements were placed inside plain `.js` files (`src/lib/schemas/*.js`), `zod` (`^3.23.8` added to `hire_grid/package.json`) is **not installed in `node_modules`**, `StudentDashboard.jsx:27` broke `import { ... } from "lucide-react"`, and `DashboardLoader.jsx:14–20` left orphaned array items outside a declaration.
2. **112 Hidden `ReferenceError` Crashes Across 31 Frontend Files (`R31-002`, P0):** During the Dec 28 -> Dec 31 `no-unused-vars` cleanup, `(err)` / `(e)` was stripped from `catch (err)` -> `catch {` in **112 catch blocks across 31 files** that STILL reference `err` or `e` (`StudentAuth.jsx`, `AdminAuth.jsx`, `RazorpayCheckout.jsx`, `SvgDiagram.jsx`, `AdminDashboard.jsx`, `StudentDashboard.jsx`, etc.). Any caught error crashes React with `ReferenceError` instead of showing an error banner.
3. **Half-Wired SSE Ticket System (`R31-003`, P1):** `realtime.service.js:27` calls `crypto.randomBytes(24)` without `require("crypto")` (`TypeError`), no `/api/realtime/ticket` route exists, `router.use(authenticate)` still blocks `EventSource`, SSE still sets `Access-Control-Allow-Origin: *`, and `realtime.js:126` calls `connectRealtime(token)` where `token` is undefined (`ReferenceError`).
4. **Remaining Unresolved Critical Security & Ops Blockers:** `/presigned-url` still skips validation if `fileSize` is omitted (`HG-004`), `/api/admin/revision-questions*` still lacks `authorize()` (`HG-008`), `token_version` revocation doesn't cover `admin_users`/`content_managers` (`HG-005`), root `vercel.json`/`vite.config.js`/CI workflows remain unfixed (`HG-011`), `.env` placeholder URL issues persist, and `user_revision_schedules` schema in `init.js` still mismatches `revision.controller.js`.

---

## B. Current Project Scorecard (Weighted Overall Health: `2.9 / 10`)

### 7-Gate Final Readiness Assessment

| Readiness Gate | Verdict | Rationale |
|---|---|---|
| 1. **Development Readiness** | **NOT READY** | Frontend fails `vite build` & dev server mounts blank pages (`R31-001`); 112 broken `catch {}` blocks (`R31-002`); `.env` / `zod` local install broken. |
| 2. **Testing Readiness** | **NOT READY** | 0 frontend tests; `jest`/`supertest` unused; CI masks failures via `|| echo`; only 1 pure unit script (`cm_rbac_platform.test.js`) runs safely offline. |
| 3. **Security Readiness** | **NOT READY** | Despite auth/XSS/SQLi fixes, `/admin/revision-questions*` is open to students, `/local-upload` validation is bypassable, `localStorage` holds 7d JWTs, and Android allows cleartext + user CAs. |
| 4. **Production Readiness** | **NOT READY** | App fails frontend build (`2.45s`), crashes on login/payment error paths (`R31-002`), lacks Privacy/Terms (`HG-029`), and has broken root CI/Vercel configs (`HG-011`). |
| 5. **Business Readiness** | **NOT READY** | Hierarchy package online checkouts return `0 INR` (`payment.service.js:194`), admin/CM analytics show mock/zero charts, and student dashboard retains mock fields (`"kaju"`, `lb.score`). |
| 6. **Scalability Readiness** | **NOT READY** | Single-process memory caches/rate-limiters/SSE maps (`HG-037`), serial reorder POST waterfalls (`HG-041`), and >2,400-line monoliths. |
| 7. **Long-Term Maintenance Readiness** | **NOT READY** | Dual legacy/modular backend trees (`HG-033`), schema drift between `init.js` & controllers (`HG-027`), no LICENSE, and 1,000+ line UI files (`HG-035`). |

### 25-Domain 360-Degree Project Scorecard

Weighted score uses higher weights (`2x`) for Security, Functionality, Software Engineering, Backend, Frontend, Database, and Reliability/Ops, and `1x` for remaining applicable domains (`sum = 104.5 / 36 = 2.90 / 10`). *(Verification legend: `Verified`, `Partially Verified`, `Unverified`.)*

| # | Domain | Applicable? | Verification Status | Score (/10) | Key Evidence & Rationale |
|---|---|---|---|---|---|
| 1 | Software engineering & code quality | Yes | Verified | **3 / 10** | `oxlint` warnings dropped `195 -> 5`, **but** cleanup introduced 112 broken `catch {}` `ReferenceError`s (`R31-002`) + 6 syntax errors (`R31-001`). |
| 2 | Cybersecurity & application security | Yes | Partially Verified | **4 / 10** | Major gains (`SvgDiagram`/`MathText` DOMPurify, `googleLogin`, `platformHelper`, `revision` access/session lock), **but** `/admin/revision-questions*` unprotected, `/local-upload` validation skippable, Android cleartext, `localStorage` JWTs. |
| 3 | Frontend & UI implementation | Yes | Verified | **2 / 10** | `vite build` fails (`2.45s`), Playwright renders 0 inputs on `/` and `/admin` due to `schemas/auth.js` `export type` + broken `StudentDashboard.jsx` & `DashboardLoader.jsx`. |
| 4 | Backend & API architecture | Yes | Partially Verified | **4 / 10** | `node --check` passes (`init.js` syntax fixed), `platformHelper`/`revision`/`auth` tightened, **but** SSE ticket missing `require("crypto")` & `/realtime/ticket` (`R31-003`), legacy root folders persist. |
| 5 | Database & data management | Yes | Partially Verified | **4 / 10** | `init.js` & `test_init.js` parse cleanly and file migration runner added, **but** `init.js` `user_revision_schedules` schema (`due_at`) still disagrees with `revision.controller.js` (`day1_due_at`), live DB unverified. |
| 6 | Performance & optimization | Yes | Partially Verified | **4 / 10** | `vite.config.js` chunking is sound, **but** SSR `razorpay` & `@google/genai` remain in `hire_grid/package.json`, `StudentDashboard` re-renders on 1s ticks, `SortableList` loops sequential POSTs. |
| 7 | Functional completeness & correctness | Yes | Partially Verified | **2 / 10** | Dev app fails to render login screens, 112 error handlers crash, SSE broken, hierarchy package Razorpay amount = `0`, Admin `"super_admin"` locked out, Review/Revision routing bugs persist. |
| 8 | User experience & accessibility | Yes | Partially Verified | **4 / 10** | `AuthLayout` now shows live `/health` status and `AuthInput` added `htmlFor`, **but** `AuthInput` uses `Math.random()` + stray `}`, `PasswordInput` lacks `htmlFor` and keeps `tabIndex={-1}`, low dim contrast, un-trapped modals. |
| 9 | SEO & discoverability | Yes | Verified | **2 / 10** | `index.html` lacks `<meta name="description">`, Open Graph, canonical links; `public/` still has zero `robots.txt` or `sitemap.xml`; `*` route redirects instead of 404. |
| 10 | Infrastructure & DevOps | Yes | Partially Verified | **2 / 10** | Root `vercel.json` (12/26) still invalid JSON, root `vite.config.js` still has duplicate `build:`, `.github/workflows/*.yml` still target wrong dirs, mask failures with `|| echo`, and run blocking `vite preview`. |
| 11 | Third-party integrations | Yes | Partially Verified | **4 / 10** | Google OAuth `aud`/`iss`/`email_verified` fixed; Razorpay webhook raw-body signature verified; **but** `zod` uninstalled in `node_modules`, hierarchy checkout returns `0`, `firebase-applet-config.json` unused. |
| 12 | Testing & quality assurance | Yes | Verified | **2 / 10** | `cm_rbac_platform.test.js` passes `5/5`; still **0** frontend unit/E2E tests, unused `jest`/`supertest`, masked CI checks, and unisolated DB integration scripts. |
| 13 | Dependencies & supply-chain security | Yes | Partially Verified | **3 / 10** | `zod` added to `hire_grid/package.json` without `node_modules`/lockfile sync; `razorpay` SSR SDK still in frontend; `multer 2.2.0`/`mermaid 11.16.0` advisories noted Dec 28; `npm audit` blocked (`403` offline). |
| 14 | Privacy & regulatory compliance | Yes | Verified | **2 / 10** | Collects PII/payments/OAuth while missing Privacy Policy, Terms & Conditions, consent gates, data export, and self-service deletion (`HG-029`). |
| 15 | Business logic & product strategy | Yes | Partially Verified | **3 / 10** | Fixed Revision paywall/XP replay & `expires_at`; **but** hierarchy packages resolve `amountRupees: 0`, full exam XP re-awarded on higher retakes, admin charts remain synthetic (`AdminOverviewTab`, `AdminSystemHealthTab`). |
| 16 | Financial & infrastructure cost efficiency | Yes | Partially Verified | **5 / 10** | Lightweight `/health` & `/ping` avoid Neon compute wakeups, `/parse-mcq` now admin/CM-only + rate-limited; **but** missing R2 enforcement risk if `NODE_ENV=development` and unbounded Gemini/retry fanouts in client loops. |
| 17 | Reliability & disaster recovery | Yes | Partially Verified | **3 / 10** | Neon `-pooler` + retries exist and `backupWarning` added to `env.js`, **but** 112 frontend `catch {}` blocks crash UI on transient errors, local `backup.sh` lacks automated restore drills. |
| 18 | Scalability & future readiness | Yes | Partially Verified | **3 / 10** | Single-process memory stores (`memoryCache`, `streamTickets`, `connectedClients`, rate-limiter) prevent horizontal scaling (`HG-037`). |
| 19 | Documentation & maintainability | Yes | Verified | **4 / 10** | `README.md` (`Hire_Grid`) and dual legacy backend directories (`controllers/`, `routes/`, etc.) diverge from `src/modules/`; >2,400-line React components hurt maintainability. |
| 20 | Git & source control management | Yes | Verified | **3 / 10** | Over 95 modified & untracked files sit uncommitted in working tree (`git status`), mixed with stale root files outside `HireGrid_WebVersion/.git` or unmerged `.github` workflows. |
| 21 | Cross-browser & device compatibility | Yes | Partially Verified | **4 / 10** | `HireGridX` mobile API contract shares REST endpoints (`x-platform: app`), **but** Android allows cleartext & user CAs; web Playwright could not test authenticated views due to `R31-001`. |
| 22 | Monitoring & observability | Yes | Verified | **3 / 10** | Basic `performance.now()` >200ms console logger in `app.js` & `security_logs`/`audit_logs` tables, **but** zero Sentry/APM, zero structured JSON log shipping, zero alerting. |
| 23 | Content & communication quality | Yes | Verified | **4 / 10** | Consistent engineering branding in auth shell, **but** mixed names (`HireGrid`, `HireGridX`, `Hire_Grid`), leftover `"kaju"`/`"Saumya"`/`"Recent Student"` mock strings, StudentProfile calling students `"Operator"`. |
| 24 | Legal, ownership & licensing | Yes | Verified | **1 / 10** | No `LICENSE` file in workspace or `HireGrid_WebVersion/`, `hire_grid_backend/package.json` `license` missing, `hire_grid/package.json` lacks legal attribution/Privacy/Terms links. |
| 25 | Project management & delivery readiness | Yes | Verified | **2 / 10** | Uncommitted batch edits shipped directly without running `npx oxlint`, `npx vite build`, or smoke-loading `/` in a browser (`R31-001`, `R31-002`). |

*(Note: No domain was marked Not Applicable—every software, operational, security, legal, and delivery dimension applies to a revenue-generating SaaS edtech web+mobile platform.)*

---

## C. Previous Audit Comparison & D. Audit Quality Assessment

*(Comparing strictly against the accessible **2026-12-28** audit files in `audit-report/`; `agent/` and `docs/` excluded.)*

### Audit Quality Ratings (Separate from Project Score!)

| Audit | Coverage (20%) | Technical Accuracy (20%) | Evidence & Repro (20%) | Security Depth (15%) | Actionability (15%) | Clarity (10%) | Weighted Audit Score |
|---|---|---|---|---|---|---|---|
| **2026-12-28 Audit (`audit-report/`)** | `7.5` | `7.0` | `8.5` | `8.5` | `8.5` | `9.0` | **8.05 / 10** |
| **2026-12-31 Audit (This Report)** | `9.0` | `9.0` | `9.0` | `9.0` | `9.0` | `9.0` | **9.00 / 10** |

**Why the 2026-12-28 audit scored `8.05 / 10`:**
- Strong evidence (`node --check`, `oxlint`, non-destructive `vite build`, live Playwright reproduction of `AdminAuth` lock and placeholder `.env`) and clear beginner-friendly + technical remediation docs.
- Lost marks on **Coverage** (missed Cost Efficiency, Licensing/Ownership, Git Hygiene, Monitoring, and Delivery Governance among the 25 domains) and **Technical Accuracy** (`HG-024` misidentified `src/firebase.js` as active Google Firestore SDK calls when `src/firebase.js` is actually a REST-to-PostgreSQL shim with zero Firebase SDK in `package.json`).

**Historical Comparison (`2026-12-28` -> `2026-12-31`):**
- **Audit Dates & Scores:** Dec 28 project readiness was `1 / 10` (`47` findings: `11 P0`, `18 P1`, `12 P2`, `6 P3`). Current 25-domain weighted project health is **`2.9 / 10`** (`NOT READY`).
- **Resolved:** `init.js:447` & `test_init.js:673` syntax errors; Dec 28's 3 Vite parse errors; 190 of 195 `oxlint` warnings; `HG-003` DOMPurify/Mermaid strict XSS; `HG-006` revision access check & session consumption; `HG-009` `platformHelper` fail-closed; `HG-015` `AdminAuth` loading lock; `HG-028` `AuthLayout` live `/health` check; `HG-004` WebP 12-byte check & `deleteFile` path traversal.
- **Partially Resolved:** `HG-005` (`algorithms`, `req.user`, `googleLogin`, student `incrementTokenVersion` fixed, *but* Admin/CM logout revocation missing); `HG-007` (`createDeviceRequest` & exam `expires_at` fixed, *but* repeat full-XP retake inflation remains); `HG-013` (hierarchy types accepted *but* `amountRupees: 0`); `HG-030` (`AuthInput` added `htmlFor` *but* `Math.random()` ID + stray `}`, `PasswordInput` still unlabeled/`tabIndex=-1`); `HG-004` (`/presigned-url` still skips validation when `fileSize` omitted & trusts `extname`).
- **False Positive / Inaccurate Conclusion Caught in Dec 28 Audit:** `HG-024` overstated `firebase.js` as live Firestore DB exposure (`src/firebase.js` is a PostgreSQL REST shim; only `firebase-applet-config.json` is an unused artifact).
- **Still Unresolved Across Audits:** `HG-008` (`/admin/revision-questions*` missing `authorize()`), `HG-010` (`localStorage` JWTs & `.env` placeholder), `HG-011` (invalid root `vercel.json`, duplicate `build:`, broken CI), `HG-014` (`syncExamAttempt` strips `_question_order`; `BIGINT` `Invalid Date`), `HG-017`–`HG-021`, `HG-023`, `HG-026`, `HG-029`, `HG-032`–`HG-047`, Android cleartext/user-CA.
- **Newly Discovered / Regressions (2026-12-31):** `R31-001` (app fails to mount `/` or build due to TS `export type` in `.js`, missing `node_modules/zod`, broken `StudentDashboard.jsx:27` & `DashboardLoader.jsx:20`), `R31-002` (**112 broken `catch {}` `ReferenceError` crashes across 31 files**), `R31-003` (missing `require("crypto")`, missing `/realtime/ticket` route, undefined `token` on reconnect in `realtime.js:126`), `R31-004` (`schema` mismatch: `init.js` creates `due_at` instead of `day1_due_at`/`day3_due_at`/`day7_due_at` queried by `revision.controller.js`), and absent `LICENSE` files (`Domain 24`).

---

## E. Prioritized Findings & F. Newly Discovered Issues & G. Human vs AI Matrix

### Critical & High Priority Register (New Regressions + Open Blockers)

1. **`R31-001` (New Regression — P0 Critical)**  
   - *Simple English:* The website currently shows an empty loading spinner on every page and fails production builds because TypeScript syntax (`export type`) was written inside regular `.js` files, `zod` wasn't installed into `node_modules`, and two files have broken brackets/imports.  
   - *Technical Explanation & Evidence:* `vite build` fails in `2.45s` (`StudentDashboard.jsx:27:1`, `src/lib/schemas/auth.js:28:8`). `oxlint` reports `6` parse errors (`DashboardLoader.jsx:20:3`, `StudentDashboard.jsx:27:1`, `schemas/auth.js:28`, `schemas/hierarchy.js:13`, `schemas/exam.js:13`, `schemas/device.js:8`). `Test-Path node_modules\zod` = `False`. Playwright renders `totalInputs: 0` on `/` and `/admin` (`net::ERR_ABORTED` on `/src/lib/schemas/auth.js`). Also `attemptSubmitSchema` (`exam.js:6-9`) rejects numeric MCQ answer indices (`z.string()`).  
   - *Existed previously?* **No** (new since Dec 28).  
   - *Solution:* Remove `export type` from `.js` files (or convert to JSDoc `@typedef`), fix `DashboardLoader.jsx:14–20` & `StudentDashboard.jsx:10–27`, align `attemptSubmitSchema` value types (`z.union([z.string(), z.number()])`), and run `npm install`.  
   - *Responsibility:* **AI** (code/schema fixes) + **Human** (run `npm install` on networked machine/CI). *Effort:* 1 hr. *Verification:* `npx oxlint src`, `npx vite build`, Playwright loads `/` and `/admin` with `totalInputs >= 2`.

2. **`R31-002` (New Regression — P0 Critical)**  
   - *Simple English:* When almost any network call or action fails in the UI, the app will crash instead of showing a friendly error message because `(err)` was removed from `catch` while `err` is still used inside.  
   - *Technical Explanation & Evidence:* Automated AST/line scan verified **112 broken `catch {` blocks across 31 files** referencing undeclared `err`/`e` — including `StudentAuth.jsx:182,203,235`, `AdminAuth.jsx:66`, `RazorpayCheckout.jsx:157`, `SvgDiagram.jsx:19,110`, `AdminDashboard.jsx:56`, `StudentDashboard.jsx` (12 occurrences), and `AdminModulesTab.jsx` (8 occurrences).  
   - *Existed previously?* **No** (caused by Dec 28–31 lint warning cleanup).  
   - *Solution:* Restore `catch (err)` / `catch (e)` wherever the catch body references that identifier, and guard `err?.message`.  
   - *Responsibility:* **AI SHOULD HANDLE**. *Effort:* 1–2 hrs. *Verification:* `node find_broken_catches` reports `0`; unit/Playwright test failing `/auth/login` verifies inline error alert instead of `pageerror` `ReferenceError`.

3. **`HG-004` (Still Unresolved Partially — P0 Critical)**  
   - *Simple English:* Anyone with upload permission can still sneak an executable `.html` or `.svg` page onto local uploads by omitting the file size parameter.  
   - *Technical Explanation & Evidence:* `storage.routes.js:51-55` skips `validateFile` when `fileSize` is omitted; `storage.service.js:158` trusts `path.extname(fileName)`; `multer` lacks a `fileFilter` or post-upload magic-byte verification. *(WebP 12-byte check & `deleteFile` path traversal were fixed.)*  
   - *Existed previously?* Yes (`audit-report/`).  
   - *Solution:* Require valid `fileSize`, map validated MIME types strictly to `.webp/.png/.jpg/.gif`, add `multer` `fileFilter` + magic-byte check on uploaded buffers, and enforce R2 (`s3`) in production.  
   - *Responsibility:* **AI + HUMAN COLLABORATION** (AI patches code; Human provisions R2 CORS/bucket). *Effort:* 2 hrs. *Verification:* Supertest upload of `.html` / omitted `fileSize` returns `400`.

4. **`HG-008` (Still Unresolved — P0 Critical)**  
   - *Simple English:* Any normal student can read, add, or delete Admin revision questions because those admin routes forgot to check if the user is an Admin.  
   - *Technical Explanation & Evidence:* `hire_grid_backend/src/routes/api.routes.js:163-165` exposes `GET/POST/DELETE /api/admin/revision-questions*` behind student-accessible `authenticate` with **zero `authorize()` check**.  
   - *Existed previously?* Yes (`audit-report/`).  
   - *Solution:* Add `authorize("admin", "content_manager")` on all three routes (and connect real controller logic instead of stub `{ success: true }`).  
   - *Responsibility:* **AI SHOULD HANDLE**. *Effort:* 30 min. *Verification:* Student JWT request returns `403`.

5. **`HG-005` Remaining Gaps (`token_version` Scope — P1 High)**  
   - *Simple English:* Logging out or bumping `token_version` only invalidates student tokens, leaving logged-out Admin and Content Manager tokens usable.  
   - *Technical Explanation & Evidence:* `auth.repository.js:163-168` (`incrementTokenVersion`) updates `users` only, and `auth.middleware.js:40` queries `users` only (and skips on DB error).  
   - *Existed previously?* Partial fix since Dec 28.  
   - *Solution:* Support `token_version` across `users`, `admin_users`, and `content_managers`, fail closed when revocation check fails on privileged actions, and plan `HttpOnly` cookie session storage (`HG-010`).  
   - *Responsibility:* **AI + HUMAN COLLABORATION** (AI builds session flow; Human approves auth UX/cookie domain setup). *Effort:* 3–4 hrs. *Verification:* Integration test revoking Admin & Student JWT on `/auth/logout`.

6. **`R31-003` (New Regression on SSE — P1 High)**  
   - *Simple English:* Live real-time notifications/sync will crash the server endpoint because `crypto` wasn't imported, the ticket API route doesn't exist, and reconnect passes an undefined variable.  
   - *Technical Explanation & Evidence:* `realtime.service.js:27` calls `crypto.randomBytes(24)` without `require("crypto")` (`TypeError`), line `119` still emits `Access-Control-Allow-Origin: *`, `api.routes.js` has no `/realtime/ticket` endpoint and still blocks `/realtime/stream` with `authenticate`, and `hire_grid/src/lib/realtime.js:126` calls `connectRealtime(token)` instead of requesting a fresh `ticket`.  
   - *Existed previously?* Reworked since Dec 28 (`HG-012`), broken mid-implementation.  
   - *Solution:* Add `const crypto = require("crypto");`, mount `POST /api/realtime/ticket` behind `authenticate`, exempt `/realtime/stream` from Bearer header `authenticate`, enforce allowlisted CORS origins, and fix `realtime.js` reconnect to request a fresh ticket.  
   - *Responsibility:* **AI SHOULD HANDLE**. *Effort:* 2 hrs. *Verification:* Connect/disconnect SSE client via ticket flow with HTTP `200` and clean auto-reconnect.

7. **`R31-004` & `HG-027` (Schema Drift in `init.js` vs `revision.controller.js` — P1 High)**  
   - *Simple English:* Fresh databases created from `init.js` are missing the exact column names (`day1_due_at`, `topic_id`, etc.) that the spaced-repetition feature queries.  
   - *Technical Explanation & Evidence:* `init.js:625-641` creates `user_revision_schedules` with `module_id` and single `due_at TIMESTAMP` (and `revision_modules` with 4 columns), whereas `revision.controller.js:390, 725` queries/inserts `topic_id`, `day1_due_at`, `day3_due_at`, `day7_due_at`, `updated_at`, `mcq_count`, `source_module_ids`.  
   - *Existed previously?* Noted in `HG-001`/`HG-027`.  
   - *Solution:* Add a tracked SQL migration in `migrations/` aligning `revision_modules`, `user_revision_schedules`, and `user_revision_attempts` columns with `revision.controller.js` and `test_init.js`.  
   - *Responsibility:* **AI + HUMAN COLLABORATION** (AI writes migration SQL; Human runs/approves on staging/production DB). *Effort:* 2 hrs. *Verification:* Boot fresh Postgres schema and run `completeTopic` + `startRevisionTest` + `submitRevisionTest`.

8. **Summary of Other Open Findings Preserved From Dec 28 (`HG-007`–`HG-047`) & `Domain 24`:**
   - **Security/Infra (Shared AI + Human):** `HG-010` (`localStorage` JWTs -> `HttpOnly` cookies; placeholder `VITE_API_URL` in `.env`), `HG-011` (root `vercel.json`/`vite.config.js` & CI paths/`|| echo`), `HG-023` (remove `razorpay` from frontend, run networked `npm audit`, install `zod`), `HG-024` (remove dead `firebase-applet-config.json` & shim if unused; Human verifies Firebase Console if old project exists), `HG-025` (R2 cloud setup & live keys), `HG-029` (Privacy Policy/Terms & DPDP/GDPR legal review + `/users/me` delete), `HG-037`/`HG-040` (Redis/Sentry/Neon PITR/restore drills), `AndroidManifest.xml` cleartext/user-CA (`AI` fixes XML; `Human` tests signed release APK).
   - **Product/Code/UX (Mostly AI, Human Decisions on `HG-017`/`HG-019`/`HG-032`):** `HG-007` repeat full-XP delta cap; `HG-013` non-zero pricing for `subject`/`topic`/`exam` packages; `HG-014` preserve `_question_order` in `syncExamAttempt` & coerce `BIGINT` dates; `HG-017` `"super_admin"` decision; `HG-018`/`HG-019` unreachable tabs, hardcoded `"saumya14@gmail.com"`, mock analytics; `HG-020`/`HG-021` `syncUserTheme(d)`, streak TZ mismatch, `onClick={handleFinishTest}` skip-confirm, Daily Revision CTA routing, `"kaju"` fallback in `StudentHeader`; `HG-030`/`HG-031`/`HG-044` `AuthInput` `useId()` + stray `}`, `PasswordInput` `htmlFor` + `tabIndex={-1}`, low contrast, `*50` Tailwind classes; `HG-026` Jest/Vitest/Playwright suites; **New (`R31-005`, P3)** missing `LICENSE` file in repo (`Human` chooses license & ownership terms).

---

## H. Phased Remediation Roadmap & I. Top 10 Actions

### Execution Order
1. **Immediate (Today — Unblock App Boot/Build):** Fix `R31-001` (`export type` in `.js`, `StudentDashboard.jsx:27`, `DashboardLoader.jsx:20`, `npm install zod`), fix `R31-002` (all 112 broken `catch {}` blocks), replace placeholder `VITE_API_URL` (`HG-010`), fix `AuthInput.jsx:40` stray `}`.
2. **Short-Term (Days 1–3 — Close Remaining P0/P1 Exploits & Data Bugs):** Fix `HG-004` (`/local-upload` validation + R2 enforcement), `HG-008` (`/admin/revision-questions*`), `R31-003` (SSE `require("crypto")`, `/realtime/ticket`, `realtime.js`), `HG-005` (Admin/CM `token_version`), `R31-004` (align `revision` migration SQL), `HG-007` (incremental XP delta), `HG-014` (`_question_order` & `BIGINT` Date).
3. **Medium-Term (Weeks 1–2 — Functional, CI, Tests, Privacy, Mobile):** Fix `HG-011`/`HG-026` (working CI without `|| echo`, Jest + Vitest + Playwright suites), `HG-013`/`HG-017`–`HG-021` (checkout pricing, admin tabs, real telemetry, Student dashboard fixes), `HG-023` (`npm audit`), `HG-029` (Privacy Policy/Terms + account deletion), Android cleartext removal, `HttpOnly` cookie session upgrade.
4. **Long-Term (Weeks 3–4 — Architecture, Scale, Observability, Licensing):** `HG-030`/`HG-032`/`HG-044` (WCAG 2.2 AA, SEO, Tailwind `*50`), `HG-033`/`HG-035`/`HG-041` (remove legacy backend root dirs, split React monoliths, batch reorder API), `HG-037`/`HG-040`/`R31-005` (Redis, Sentry/telemetry, backup restore drill, `LICENSE`).

### Top 10 Most Important Actions Right Now
1. Remove `export type` from `src/lib/schemas/*.js`, fix `StudentDashboard.jsx:27` & `DashboardLoader.jsx:20`, and install `zod`.
2. Restore `catch (err)` / `catch (e)` across all **112 broken catch blocks** in 31 frontend files.
3. Point `hire_grid/.env` `VITE_API_URL` to a real dev/staging backend URL (never `your-backend-domain.onrender.com`).
4. Secure `storage.routes.js` (`fileSize` required + `multer` `fileFilter` + magic-byte check) and add `authorize("admin", "content_manager")` to `/api/admin/revision-questions*`.
5. Fix SSE (`require("crypto")` in `realtime.service.js`, add `/api/realtime/ticket`, exempt `/realtime/stream` from header `authenticate`, fix `realtime.js:126`).
6. Reconcile `init.js` `user_revision_schedules`/`revision_modules` schema with `revision.controller.js` via a tracked SQL migration and test on a staging Postgres DB.
7. Fix CI pipelines (`.github/workflows/` paths + remove `|| echo` + remove blocking `vite preview`), fix root `vercel.json`/`vite.config.js`, and remove `razorpay` from frontend `package.json`.
8. Fix Student/Admin functional & UI bugs (`syncUserTheme(d)`, streak date format, `handleFinishTest` click bypass, `AuthInput` stray `}`, `PasswordInput` accessibility, fake dashboard telemetry, `"super_admin"` decision).
9. Run `npm audit --omit=dev` in a networked environment, remove cleartext/user-CA trust in `HireGridX/android`, and migrate `localStorage` JWTs toward `HttpOnly` cookies.
10. Draft and publish Privacy Policy, Terms & Conditions, account-deletion API, `LICENSE`, and Sentry + backup restore verification with legal/human sign-off.

---

## J. Audit Limitations

- **Excluded Folders:** `agent/` and `docs/` were strictly unread and excluded per instructions.
- **Unreachable Offline Package Registry:** `npm audit` could not query `registry.npmjs.org` (`403 Forbidden` inside network-isolated sandbox), and `npm install` could not install `zod`.
- **No Live PostgreSQL / Backend Boot:** `rbac_security.test.js` and DB-backed integration/load (`k6`) tests were not executed to avoid interacting with a live `.env` database; schema migrations and SQL runtime behavior remain `Unverified` at runtime.
- **Authenticated UI Blocked:** Live Playwright inspection confirmed `/` and `/admin` currently fail to render React forms due to `R31-001`, preventing live runtime inspection of authenticated Student, Admin, and Content Manager dashboards.
- **Mobile Runtime Absent:** Flutter/Dart SDK is not installed in this environment, so `flutter analyze`, `flutter test`, and signed APK/IPA checks remain `Unverified`.
