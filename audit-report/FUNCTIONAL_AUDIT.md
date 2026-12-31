# HireGrid_WebVersion — Functional & Cross-Module Consistency Audit (`FUNCTIONAL_AUDIT.md`)

**Audit Date:** 2026-12-28  
**Methodology:** End-to-end trace across `Frontend -> API Client -> Routes/Middleware -> Controllers/Services -> PostgreSQL / Response -> Frontend State`.

---

## Implemented User Roles

1. **Student (`role: "student"`):** Registration, login, profile updates, academic branch selection, daily goals, company & general test modules, timed exam attempts & review, daily revision tests, placement mission cycles, leaderboards, device unlock requests, access requests, and Razorpay plan/module payments.
2. **Content Manager (`role: "content_manager"`):** Platform-scoped (`web`, `app`, or `both`) content authoring for modules, companies, exams, branches, news, revision questions, and placement missions.
3. **Administrator (`role: "admin"`):** Full platform management, users, content managers, payment/device/access request approvals, plans, audits, security logs, maintenance, and system health.
4. **UI/Backend Mismatch — Non-Existent `super_admin` Role (`HG-017`):** `AdminUsersTab.jsx:748` lets admins create `"super_admin"` operators, whereas `AdminDashboard` (`App.jsx:32`) and backend `authorize("admin")` reject `"super_admin"`—locking created accounts out immediately (`403` / redirect to `/admin`). *(Note: Recruiter/employer job-posting workflows from generic recruitment templates do **not** exist in HireGrid; HireGrid is a placement-preparation & assessment platform.)*

---

## Critical Functional & Integration Failures

### Finding ID: HG-001 (App Boot Blocker)

**Title:** Backend Server Fails to Boot Due to Syntax & SQL Errors in `src/database/init.js`  
**Severity:** P0 | **Confidence:** Confirmed (`node --check` exit code 1)  
**Affected file:** `HireGrid_WebVersion/hire_grid_backend/src/database/init.js:433-478, 536-538, 595-638`  
**Problem:** Unclosed template string / embedded JS `await pool.query(...)` inside `v6Tables` backtick literal produces `SyntaxError: Unexpected identifier 'INTO'` at line 447 (`node --check` verified). Even past line 447, it uses unsupported PostgreSQL `ADD CONSTRAINT ... IF NOT EXISTS`, top-level `await` outside `initDb()` in a CommonJS file, non-existent `revision_schedule` columns (`day1_due_at`, `day3_due_at`, `day7_due_at`), and lacks migrations v8–v15.  
**Impact:** `src/server.js` cannot start; all backend APIs are non-functional from the repository source.

---

### Finding ID: HG-002 (Frontend Production Build Blocker)

**Title:** Vite Production Build Fails on 4 Parse Errors Across 3 Components  
**Severity:** P0 | **Confidence:** Confirmed (`oxlint` + `vite build` exit code 1)  
**Affected file:** `StudentDashboardView.jsx:196`, `AdminMaintenanceTab.jsx:217`, `AdminSystemHealthTab.jsx:101`  
**Evidence:**  
- `StudentDashboardView.jsx:196`: Unescaped nested quotes inside `className="... {goal.completed ? "text-[#374151]" : "text-[#6B7280]"}"`.  
- `AdminMaintenanceTab.jsx:217`: Invalid `total += --; // Placeholder`.  
- `AdminSystemHealthTab.jsx:101`: Invalid escaped quotes `\"Recent Student\"` outside string literal.  
**Impact:** `npx vite build` aborts after 5.16s and produces zero production bundle (`dist`); Vite dev server skips dependency pre-bundling on startup.

---

### Finding ID: HG-012

**Title:** Real-Time SSE Stream Fails with 401 & Poisoned Login Tokens  
**Severity:** P1 | **Confidence:** Confirmed  
**Affected file:** `hire_grid_backend/src/routes/api.routes.js:31, 175`, `src/services/realtime.service.js:54-60, 99`, `hire_grid/src/lib/realtime.js:64`  
**Problem:** Browser `EventSource` cannot send custom `Authorization` headers, so `realtime.js:64` sends `?token=...` in the URL. However, `api.routes.js:31` attaches `router.use(authenticate)` (Header-only Bearer extraction) before `/realtime/stream`, rejecting every `EventSource` connection with `401`. Even if reached, `realtime.service.js:54` inserts the user's 7-day JWT into `usedTickets`, causing subsequent reconnects to be rejected.  
**Impact:** Real-time dashboards, permission refreshes, and live maintenance updates never connect.

---

### Finding ID: HG-013

**Title:** Broken Subject/Topic/Exam Purchases & Missing Post-Payment Cache Refresh  
**Severity:** P1 | **Confidence:** Confirmed  
**Affected file:** `PackagePreviewView.jsx`, `PremiumPurchaseView.jsx`, `hire_grid_backend/src/services/payment.service.js:179`  
**Problem:** `PackagePreviewView` renders checkout flows for `subject`, `topic`, and `exam` item types, but `payment.service.js:179` rejects those types with HTTP `400`. Meanwhile, `PremiumPurchaseView` completes Razorpay verification without invalidating the cached `/users/me` or plan entitlement entries in `api.js` (`CACHE_TTL = 30s`), leaving paid content appearing locked until manual refresh/expiry.  
**Impact:** Paying students encounter failed checkouts or delayed unlocks after real monetary transactions.

---

### Finding ID: HG-014

**Title:** Broken Exam Attempt Question Order Sync & `Invalid Date` Exam Review  
**Severity:** P1 | **Confidence:** Confirmed  
**Affected file:** `hire_grid_backend/src/modules/exam-attempts/exam-attempts.service.js:138-140, 678, 701`  
**Problem:** `syncExamAttempt` (`138-140`) strips `_question_order` from `attempt.answers`, breaking shuffled question state across reloads. `getExamAttemptReview` (`678, 701`) permits reviewing `expired` attempts and passes PostgreSQL `BIGINT` epoch strings directly to `new Date(attempt.submitted_at)`, evaluating to `Invalid Date` / `NaN`.

---

### Finding ID: HG-016

**Title:** `Maximum update depth exceeded` React Loop on Unauthenticated `/student-dashboard` Redirect  
**Severity:** P1 | **Confidence:** Confirmed (Live Playwright reproduction)  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/App.jsx`, `src/lib/authGuard.js`, `src/pages/student/StudentAuth.jsx`  
**Evidence:** Navigating to `/student-dashboard` with non-JWT `localStorage.token = 'dummy'` caused `ProtectedStudent` to redirect to `/`, emitting 8 consecutive React console errors: `"Maximum update depth exceeded. This can happen when a component calls setState inside useEffect..."`.

---

### Finding ID: HG-017 & HG-018 & HG-019

**Title:** Broken Admin Console Navigation, Non-Existent Delete Endpoints & Fabricated Analytics  
**Severity:** P1 | **Confidence:** Confirmed  
**Affected file:** `AdminDashboard.jsx`, `AdminOverviewTab.jsx`, `ContentManagerDashboard.jsx`, `AdminUsersTab.jsx`  
**Problems:**  
1. `AdminUsersTab.jsx:748` allows creating `"super_admin"` operators rejected by backend `authorize("admin")` (`HG-017`).  
2. `AdminDashboard.jsx` hardcodes `"saumya14@gmail.com"`, leaves header `searchQuery` unwired, fails to mount/route `AdminSystemHealthTab`, `AdminMaintenanceTab`, `AdminPlacementMissionTab`, and `HierarchyBuilder`, and breaks People sidebar subtabs (`HG-018`).  
3. `AdminUsersTab.executeDeleteStudent` fires `DELETE` requests to non-existent `/scores`, `/purchases`, and `/notifications` API routes (`HG-018`).  
4. `AdminOverviewTab` counts `activeStaffCount` from student-only `/users` (always `0`) and plots synthetic growth charts; `ContentManagerDashboard` hardcodes all-zero `barChartData`, fake `+4/+860 this month` deltas, and mock `recentActivity` (`HG-019`).

---

### Finding ID: HG-020 & HG-021 & HG-022 & HG-041

**Title:** Student Dashboard Logic Bugs, Theme Object Mismatch & Broken Plan/Module/Drag Handlers  
**Severity:** P1 (`HG-020`–`HG-022`), P2 (`HG-041`) | **Confidence:** Confirmed  
**Affected file:** `StudentDashboard.jsx:539, 540-560, 1833`; `StudentDashboardView.jsx:67-77, 196, 216, 377, 469`; `AdminPlansTab.jsx`; `AdminModulesTab.jsx:880-935`; `SortableList.jsx:64-73`  
**Problems:**  
- `StudentDashboard.jsx`: calls `syncUserTheme(d)` with the entire user object rather than `d.theme`; streak validation compares an ISO timestamp to `en-CA` date string resetting active streaks to `0`; line 1833 passes click event `onClick={handleFinishTest}` as truthy `bypassConfirm`, submitting the live exam without a confirmation modal!  
- `StudentDashboardView.jsx`: `m.subject === m.subject` always evaluates true and `new Set(objects)` fails deduplication; Daily Revision CTA opens `"general"` instead of `"revision"`; mini leaderboard reads missing `lb.score`; Review button launches `onStartModule` (starting a new attempt instead of reviewing).  
- `AdminPlansTab.jsx`: wizard reads `module.name` instead of `title` and issues duplicate `POST`/`DELETE` calls.  
- `SortableList.jsx:64-73`: sends sequential `for..of await api.post(...)` requests on reorder and silently catches errors, leaving UI order diverged from DB.
