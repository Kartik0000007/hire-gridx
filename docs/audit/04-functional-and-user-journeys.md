# 04 — Functional & User Journeys Audit

**Audit Mode:** Static Code, Route, Contract & Cross-Platform Flow Inspection (`NOT VERIFIED` at live runtime — `node_modules` absent, Flutter SDK not installed, no local PostgreSQL instance).  
**Scope:** End-to-end functional workflows across Web (`hire_grid/src/`), Mobile (`HireGridX/lib/`), and Backend (`hire_grid_backend/src/` + legacy `controllers/`).

---

## 1. Role-Based User Journey Map (Mermaid)

```mermaid
flowchart TD
    %% Roles & Entry
    G[Guest / Unauthenticated] -->|Web /| SA[StudentAuth Login/Signup]
    G -->|Web /admin| AA[AdminAuth Operator Login]
    G -->|Mobile /splash| MS[Mobile Login / Signup / Forgot Password]

    %% Guest -> Auth
    SA -->|POST /api/auth/signup| SD_ONBOARD
    SA -->|POST /api/auth/login| OTP_CHECK{Web expects otpRequired?}
    OTP_CHECK -->|POST /auth/login/verify-otp 404 BROKEN| SA
    OTP_CHECK -->|No otpRequired -> JWT| DEV_CHECK{Device Limit Check}

    MS -->|POST /api/auth/login| DEV_CHECK
    MS -->|Forgot Password -> /auth/send-otp NO RESET FLOW| MS
    AA -->|POST /api/auth/login isAdminLogin:true| ROLE_SPLIT{Role?}

    %% Device Gate
    DEV_CHECK -->|Web: limit reached| DEV_REQ[StudentBlocked -> POST /api/device-requests]
    DEV_CHECK -->|App: platform=app bypasses APP_API_KEY| SD_ONBOARD
    DEV_CHECK -->|Allowed| SD_ONBOARD

    %% Student Onboarding
    SD_ONBOARD{Has branch_id?} -->|Web: Missing branch_id| WEB_BR[Branch Picker Modal -> PUT /users/:id]
    SD_ONBOARD -->|Mobile: BranchSelectionScreen| MOB_BR[Local Provider Only - NOT PERSISTED]
    WEB_BR --> SD_HOME[Student Dashboard]
    MOB_BR --> SD_HOME

    %% Student Core Journeys
    SD_HOME --> COMP[Companies & Company Exams]
    SD_HOME --> LEARN[Hierarchy: Branch -> Subject -> Topic -> Module]
    SD_HOME --> PLANS[Plans & Payment Proof Submission]
    SD_HOME --> MISSION[Placement Missions & Leaderboard]
    SD_HOME --> REV[Spaced Repetition Revision]
    SD_HOME --> PROF[Profile, Feedback & Notifications]

    %% Access & Payment Flow
    COMP -->|Locked| ACC_REQ[Request Access -> BROKEN end-to-end]
    COMP -->|Unlock| PAY_WEB[Web: POST /payment-requests]
    PLANS -->|Mobile: POST /payment-requests 500 type error| PAY_MOB[Mobile Checkout]

    %% Exam Flow
    COMP -->|Start Exam| EX_START[POST /attempts/start]
    LEARN -->|Master subTest: attemptId=null BROKEN| EX_START
    EX_START --> EX_RUN[Timer + Anti-Cheat + 30s Sync]
    EX_RUN -->|Submit| EX_SUB[POST /attempts/:id/submit]
    EX_SUB --> EX_RES[Score + XP + Review]

    %% Revision Flow
    REV -->|Web: NO Student Revision UI| SD_HOME
    REV -->|Mobile: /revisions/start -> /attempts/submit 404 BROKEN| EX_RES

    %% Staff Journeys
    ROLE_SPLIT -->|content_manager| CM_DASH[ContentManagerDashboard]
    CM_DASH --> CM_CRUD[Companies, Branches, Modules, Exams, Revisions, Missions, News]

    ROLE_SPLIT -->|admin| AD_DASH[AdminDashboard]
    AD_DASH --> AD_PAY[Approve Payment -> Backend does NOT grant access; Web double-writes]
    AD_DASH --> AD_DEV[Approve Device -> Adds device & increments max_devices]
    AD_DASH --> AD_HIDDEN[Unreachable Tabs: PlacementMission, HierarchyBuilder, SystemHealth, Maintenance, AccessRequests]
```

---

## 2. Role-by-Role Workflow Audit & Edge Cases

### 2.1 Guest (Unauthenticated)
1. **First Visit & Route Guards**:
   - **Web (`hire_grid/src/App.jsx:144-167`)**: `/` renders `StudentAuth`, `/admin` renders `AdminAuth`, wildcard `*` redirects to `/`. Protected routes check `isAuthenticated()` (`hire_grid/src/lib/authGuard.js:11-26`), which decodes JWT `exp` client-side.
   - **Mobile (`HireGridX/lib/core/router/app_router.dart:44-63`)**: `/splash` checks `getCurrentUser()` and routes to `/login`, `/branch-selection`, or `/home`.
2. **Sign Up & Email Verification (`FUNC-M4-01`, `SEC-M4-01`)**:
   - **Expected**: Student signs up, verifies email via OTP (or signs in via Google), gets assigned `student` role and `branch_id`.
   - **Actual (Web & Backend)**:
     - `hire_grid_backend/src/modules/auth/auth.service.js:24-70`: `signup()` reads `role` directly from `req.body` and branches to `users`, `content_managers`, or `admin_users` with **zero authorization guard**—an unauthenticated caller can register as `role: "admin"` and obtain a signed Super Admin JWT.
     - `hire_grid_backend/src/modules/auth/auth.repository.js:81-87`: `createStudent()` immediately inserts `email_verified = TRUE`, making `/api/auth/send-otp` and `/api/auth/verify-otp` completely bypassed during web/mobile signup.
     - `hire_grid/src/pages/student/StudentAuth.jsx:550-585`: Signup sends `branch` (string name such as `"Mechanical Engineering"`) instead of `branchId` (UUID in `branches`), so every newly registered web student lands on `StudentDashboard` with `branch_id = NULL` and is immediately forced through the `"Choose Your Branch"` onboarding gate (`StudentDashboard.jsx:908-1009`).
     - `hire_grid/src/pages/student/StudentAuth.jsx` exposes **no Google Sign-In UI** even though `POST /api/auth/google` exists on the backend.
3. **Login OTP & Forgot Password Flows (`FUNC-M4-02`, `FUNC-M4-03`)**:
   - **Web `StudentAuth.jsx:160, 195, 256, 631`**:
     - Expects `res.otpRequired` from `POST /api/auth/login` and calls `POST /api/auth/login/verify-otp` and `POST /api/auth/login/resend-otp`. Neither route exists in `hire_grid_backend/src/modules/auth/auth.routes.js:1-24` (which only exposes `/send-otp`, `/verify-otp`, `/resend-otp`), and `auth.service.js:login()` never sets `otpRequired`. Thus web 2FA login OTP is unreachable dead code.
     - `"Forgot Password?"` (`StudentAuth.jsx:631`) is a non-interactive `<span>` with `cursor: "default"`.
   - **Mobile `forgot_password_screen.dart:24-39` + `http_repositories.dart:129-140`**:
     - Calls `POST /api/auth/send-otp` and displays `"Reset Link Sent! We have emailed a password reset link"`, whereas the backend only sends a 6-digit verification code and has **no password-reset endpoint** (`reset-password`) to enter an OTP and set a new password.

---

### 2.2 Student (Web & Mobile)

#### A. Device Limit & Multi-Device Requests (`FUNC-M4-04`)
- **Backend (`auth.controller.js:18-24`, `platform.middleware.js:47-63`)**:
  - `platformMiddleware` defaults missing `x-platform` headers to `req.platform = "app"`, and requires `APP_API_KEY` (`req.isTrustedApp`) to bypass device limits.
  - However, `auth.controller.js:18-24` computes `const isApp = req.platform === "app" || req.headers?.["x-platform"]?.trim()?.toLowerCase() === "app" || ... || req.isTrustedApp === true;`. Any client omitting `x-platform` or passing `x-platform: app` **without `APP_API_KEY`** sets `isApp = true` and completely bypasses device limit enforcement.
- **Web (`StudentDashboard.jsx:337-349`)**:
  - Checks `if (currentUserDoc.deviceId && currentUserDoc.deviceId !== currentDeviceId) setDeviceBlocked(true)`. Because `auth.repository.js:132` overwrites `users.device_id` with whichever device logged in most recently, granting a student `max_devices = 2` still locks out Device #1 as soon as Device #2 logs in (`deviceId !== currentDeviceId`), ignoring `allowed_devices`!
  - `AdminOverviewTab.jsx:572` also mislabels `device_requests.device_id` (the newly requested device) as `"Current Device"`.

#### B. Branch Selection & Filtering (`FUNC-M4-05`)
- **Web (`StudentDashboard.jsx:908-947`)**: Calls `setDoc(doc(db, "users", uid), { branchId, branch })` -> `PUT /api/users/:id`, persisting `branch_id` to PostgreSQL.
- **Mobile (`branch_selection_screen.dart:41-56`)**: `_onContinue()` only sets in-memory Riverpod state (`selectedBranchIdProvider`) and **never calls `/api/users`**; the student's `branch_id` in PostgreSQL remains `NULL` (falling back to the `General` branch on the backend) and is lost on app restart.
- **Mobile `HttpModuleRepository.getBranches` (`http_repositories.dart:317-340`)**: Queries `/hierarchy-nodes` (`general_branch`) first and only falls back to `/branches/active` if empty—mixing two different domain concepts (`branches` access-control branches vs. `hierarchy_nodes` learning categories).

#### C. Dashboard, Catalog, Access Control & Sub-Tests (`FUNC-M4-06`, `FUNC-M4-07`, `FUNC-M4-08`)
- **Hardcoded Dashboard Placeholders (`StudentDashboardView.jsx:33-125, 245-535`)**:
  - `todayGoals`, `subjects` (75%/60%/40%/55%), `defaultExams`, `defaultRecentTests`, `"Infosys Hiring Challenge"`, mini leaderboard (`Ananya Patel 98.5%`, `Karan Mehta 96.0%`), `"Valid till 30 Sep 2026"`, and `"TCS NQT 2026 Registration Open"` are hardcoded static values rather than live API state (even though `placementMissions` and `leaderboard` props are passed in).
- **Access Control Asymmetry (`accessControl.js:45, 209` vs `accessChecker.service.js:319`)**:
  - Frontend `hasAccess()` is **default-deny** and treats `company` items with `accessType: "free"` as locked (`&& normType !== "company"` at `accessControl.js:45`), whereas `StudentCompaniesView.jsx:115` displays a `"Free"` badge on them—causing a free company to show `"Free"` on the card yet show `"Unlock Company Assessments"` inside! Conversely, backend `verifyUserItemAccess()` is **default-allow** when an item is not explicitly marked premium/paid or linked to a plan.
- **Question Count Always `0 Qs` (`StudentCompaniesView.jsx:264` & `StudentDashboard.jsx:1244`)**:
  - `modules.repository.js:73` strips `questions: []` and returns `questionCount`, while `StudentCompaniesView.jsx:264` renders `{mod.questions?.length || 0} Qs` (always `0 Qs`).
- **Master Module Sub-Tests Broken (`StudentDashboard.jsx:1235-1280`)**:
  - Clicking `"Start"` on a `subTest` sets `activeModule` locally without calling `POST /api/attempts/start` (`attemptId` stays `null`), and `subTest.questions` is empty (`modules.repository.js:73`). Submitting then hits `POST /api/attempts/null/submit` -> 404.
- **Access Request Flow Completely Broken (`StudentDashboard.jsx:409-428`, `misc.service.js:158-167`, `AdminAccessRequestsTab.jsx:27-57`)**:
  - Student submits `{ userId, userName, userEmail, itemId, itemType, itemName }` to `POST /api/access-requests`.
  - Backend `access_requests` table (`init.js:169-174`) only has `(id, user_id, status, created_at)`, so `createAccessRequest` drops `userName`, `userEmail`, `itemId`, `itemType`, `itemName`.
  - `AdminAccessRequestsTab.jsx` tries to update via `setDoc(..., { merge: true })` (which calls non-existent `GET /api/access-requests/:id`, then `POST /api/access-requests` causing a PK violation) and crashes on `request.itemType.charAt(0)` (`undefined`). Furthermore, `AdminAccessRequestsTab` is **never imported or rendered** in `AdminDashboard.jsx` or `ContentManagerDashboard.jsx`.

#### D. Plans, Payments & Approval (`FUNC-M4-09`, `FUNC-M4-10`)
- **Backend Approval Does Not Grant Entitlements (`plans.service.js:285-291`)**:
  - `PUT /api/payment-requests/:id` only updates `payment_requests.status = $1`. It never updates `users.has_full_premium`, `active_plan_id`, `plan_expiry`, `granted_*_access`, or `purchases`, nor emits an SSE event.
  - Web `AdminPaymentRequestsTab.jsx:39-78` attempts to compensate client-side by calling `PUT /api/users/:id` twice, but sends `updateData["fullPremiumExpiry"] = expiry`, a field that does **not** exist in `users.service.js` or PostgreSQL (`plan_expiry`), so full-premium expiry is silently lost.
  - Deleting a rejected/processed payment request in `AdminPaymentRequestsTab.jsx:90` calls `DELETE /api/payment-requests/:id`, which **does not exist** (`404`).
- **Mobile Payment Submission Crashes (`http_repositories.dart:911-935`, `payment_method_screen.dart:102-190`)**:
  - `HttpPlanRepository.submitPaymentProof` hardcodes `itemType: 'full_premium'`, `amount: 1499`, and `duration: '3 months'` (a string sent to PostgreSQL `INTEGER` column `payment_requests.duration` -> **500 Internal Server Error**).
  - `PaymentMethodScreen` displays hardcoded `"₹199"` and `"hiregridx@okhdfcbank"` rather than `GET /api/plans/:id` and `GET /api/settings/payment`, and uses a fake boolean `_isProofUploaded` instead of uploading a screenshot.
  - `HttpPlanRepository.getPaymentHistory` calls `GET /api/payment-requests`, which is restricted to `authorize("admin")` (`api.routes.js:84`) -> **403 Forbidden** for students.

#### E. Exam Taking, Anti-Cheat, Sync, Submit & Review (`FUNC-M4-11`, `FUNC-M4-12`)
- **Regular Exam Submit Drops Answers & Breaks Review (`exam-attempts.service.js:418, 600-646`)**:
  - `submitExamAttempt` updates `exam_attempts` with ONLY `status = 'submitted', last_activity = $1`—never persisting `finalAnswers`, `_score`, `_correctCount`, `_xpEarned`, `_timeTakenSeconds`, or `submitted_at` (and columns `submitted_at` and `score` do not even exist on `exam_attempts` in `init.js:306-317`).
  - Consequently, `GET /api/attempts/:id/review` returns `score: 0`, `timeTakenSeconds: 0`, and misses any answers submitted only in `/submit` (not pre-synced via `/sync`).
  - Moreover, `GET /api/attempts/:id/review` does **not** check `attempt.status === 'submitted'`, leaking all `correctAnswers` while an exam is still `'active'`.
- **Retake Spoiler & XP Double-Award (`modules.service.js:69-77`, `exam-attempts.service.js:353-366`)**:
  - `getModuleQuestions` sets `includeCorrectAnswers = true` if `module_scores[id]` exists, revealing answers if a student retakes a module.
  - `submitExamAttempt` lacks `FOR UPDATE` locking on `exam_attempts` and adds `xpEarned` again whenever `scorePercentage > prevScore`, enabling duplicate XP on concurrent submit clicks or incremental retakes.
  - `POST /api/scores` (`submitScoreDirect`) allows students to submit raw answers directly without starting a timed attempt or anti-cheat session.
- **Mobile Exam Fallback & Placement Mission Routing (`exam_screen.dart:76, 331`, `mission_detail_screen.dart:262`)**:
  - On any `startExam()` failure (including 403 locked premium or 404), `ExamScreen` silently falls back to `MockData.sampleQuestions` instead of displaying an error.
  - `MissionDetailScreen` navigates to `/exam/att_mis_${exam.id}`, which `HttpExamRepository.startExam` routes to `POST /api/attempts/start` (`moduleId: 'mis_...'`) instead of `/api/placement-mission/attempts/start`, failing and falling back to mock questions.
  - `ExamScreen._submitExam` catches and ignores submit errors, navigating to `ExamResultScreen` even when submission failed.

#### F. Placement Missions & Leaderboard (`FUNC-M4-13`)
- **Mobile `getCurrentMission` Always Empty (`http_repositories.dart:795-820` vs `placement-mission.service.js:103`)**:
  - Mobile filters on `cycle['platform'] == 'app' || 'both'`, but backend `getMissions()` returns `cycle: { id: cycle.id, name: cycle.name }` without `platform`, so Mobile always shows `"No Active Missions"`.
- **Web Upgrade Button Dead (`PlacementMissionView.jsx:143-146`)**:
  - Queries `document.querySelector('[label="Premium Plans"]')`, which returns `null` because `StudentSidebar.jsx:29` renamed the tab to `"My Plans"` and uses `title`, not `label`.
- **Non-Premium Mission Grant Leak & Submit Contradiction (`placement-mission.service.js:30-98, 226`)**:
  - `getMissions()` filters `allowedModules` for non-premium users with explicit grants, but then builds `missions` from `allModules` (leaking ungranted missions). Meanwhile `submitMissionAttempt()` hard-blocks `!isPremium` even if the student was allowed to start the attempt via explicit grant.
- **CM Mission Platform Ignored (`placement-mission.service.js:500-544`)**:
  - `createMissionCM` and `updateMissionCM` never accept or store `platform`, forcing all created missions to the DB default `'web'`.

#### G. Spaced Repetition Revision & Notifications (`FUNC-M4-14`, `FUNC-M4-15`)
- **Web Missing Student Revision UI**: Web has `AdminRevisionModulesTab.jsx`, `StudentDashboardView` has a `"Daily Revision"` card pointing to `"general"`, and backend has `/api/revisions/*`—but Web has **no student revision schedule/test UI** at all.
- **Mobile Revision Submit 404 & Active Controller Split-Brain (`revision.controller.js` vs `controllers/revisionController.js` vs `http_repositories.dart:1150-1197`)**:
  - `src/modules/revision/revision.controller.js` (active route handler) leaks `correctOption` / `correctAnswerIndex` and `explanation` on `startRevisionTest`, doesn't create an `exam_attempts` row, and its `submitRevisionTest` trusts client-supplied `score`/`totalQuestions`.
  - Meanwhile Mobile `RevisionScreen` opens `/exam/rev_$targetId`, which calls `POST /revisions/start/$topicId`, then submits via `POST /attempts/$attemptId/submit` -> **404 Exam session not found**. Even if Mobile called `/revisions/submit`, `HttpRevisionRepository.submitRevisionExam` sends `{ attemptId, answers, timeTaken }` which active `revision.controller.js` ignores (saving `score = 0` and never marking `user_revision_schedules` completed).
- **Scheduler Status Mismatch (`scheduler.service.js:85` -> `controllers/revisionController.js:495`)**:
  - `processDueRevisions()` sets `day1_status = 'notified'` in `user_revision_schedules`, while active `src/modules/revision/revision.controller.js:285-315` only checks `'pending' | 'due'`—making notified due revisions vanish from `todayDue`.
- **Feedback & Profile Persistence (`StudentDashboard.jsx:1121`, `users.service.js:52`, `http_repositories.dart:1070`)**:
  - Student profile fields `collegeName`, `universityName`, `graduationYear` and `streak`/`lastExamAttemptDate` are stripped by `users.service.js` `allowedStudentKeys` and lack DB columns.
  - Mobile `submitFeedback` sends `category`, whereas backend expects `feedbackType` (`feedback_type` saved as `NULL`).
  - Web students have no Notifications UI, and `news.service.js` creates `'news'` notifications (`platform: 'app'`) for all students without platform filtering.

---

### 2.3 Content Manager & Super Admin Consoles (`FUNC-M4-16`, `FUNC-M4-17`)
- **Unreachable / Broken Navigation in `AdminDashboard.jsx:185-236, 387-436`**:
  - `"Content Managers"` and `"Admins & Staff"` sidebar links both open `"people"/"users"` (though `AdminUsersTab` handles subtabs internally), `"Announcements"` opens `AdminFeedbacksTab`, and **5 lazy-loaded workspaces** (`AdminPlacementMissionTab`, `HierarchyBuilder`, `AdminSystemHealthTab`, `AdminMaintenanceTab`, `AdminAccessRequestsTab`) have **no sidebar navigation links** (and `AdminPremiumAnalyticsTab` and `AdminAccessRequestsTab` are never mounted at all). `AdminOverviewTab`'s quick-link `"14. Analytics"` targets `monitoring/analytics` which has no handler in `AdminDashboard.jsx`.
- **Unreachable `HierarchyBuilder` in `ContentManagerDashboard.jsx:42, 742`**:
  - Lazy-imported and rendered for `activeTab === "learning"`, yet no sidebar button ever sets `activeTab` to `"learning"`.
- **Hardcoded Mock Telemetry**:
  - `ContentManagerDashboard.jsx:101, 210-258` renders hardcoded `11,932` questions, synthetic `+4/+18/+860` growth text, synthetic bar chart data, and static `recentActivity` entries.
  - `AdminSystemHealthTab.jsx:88-103` renders hardcoded mock activities, mock leaderboard, and static `"781 Participants / 535 Completed / 4 flagged"` metrics with non-functional `AttentionItem` buttons.
  - `AdminMaintenanceTab.jsx:113-170` exposes 10 dummy cleanup checkboxes with fabricated record counts and tries to delete non-existent `scores`, `gateScores`, `DELETE /notifications/:id`, and `DELETE /payment-requests/:id`.
- **Broken Staff Update SQL (`admin-users.repository.js:88-96`)**:
  - Missing `$` prefix on parameterized placeholders (`password = ${paramIndex++}` and `allowed_platforms = ${paramIndex++}`) causes PostgreSQL syntax errors whenever updating a staff member's password or `allowedPlatforms`.
- **Broken Table Alignment (`AdminRevisionModulesTab.jsx:494-550`)**:
  - Table header has 7 columns (`Platform` included) while `<tbody>` renders 6 `<td>` cells, shifting `Status` and `Actions` one column left.
- **No-Op Audit Logger (`hire_grid/src/auditLogger.js:1-4`)**:
  - `logAudit()` is a stub `return;`, leaving admin/CM UI actions unlogged.

---

## 3. Cross-Platform (`Web` vs `App`) Parity Matrix

| Workflow | Web (`hire_grid`) | Mobile (`HireGridX`) | Backend Contract Gap |
|---|---|---|---|
| **Auth / OTP / Reset** | Login OTP UI calls missing `/auth/login/*` endpoints; Forgot Password is static text | Forgot Password calls `/auth/send-otp` without reset screen | No `reset-password` endpoint; `signup` allows `role: "admin"` & sets `email_verified = TRUE` |
| **Branch Onboarding** | Persists `branchId` via `PUT /users/:id` | Updates local Riverpod state only; lost on restart | Signup ignores `branchId`; mobile queries `/hierarchy-nodes` instead of `/branches/active` |
| **Realtime Sync (SSE)** | Fails 401 (`EventSource` cannot send `Bearer` header; `authenticate` ignores `?token=`) | Sends `Bearer` header via `HttpClient` | `api.routes.js` applies `authenticate` before `/realtime/stream` |
| **Payment Proof** | Submits valid integer `duration`; admin approval double-calls `/users/:id` & drops `fullPremiumExpiry` | Sends string `'3 months'` -> 500 error; `getPaymentHistory` -> 403; hardcoded ₹199 & fake screenshot | `PUT /payment-requests/:id` does not grant entitlement; no `DELETE /payment-requests/:id` |
| **Exams & Anti-Cheat** | Fullscreen/blur guard + `/attempts/*`; master `subTests` fail (`attemptId=null`) | Falls back to `MockData` on errors; `MissionDetailScreen` hits wrong route | `submitExamAttempt` omits saving `answers`/`score`; `/review` leaks active exam answers |
| **Placement Missions** | Works for premium; `"Upgrade"` button selector broken | Always shows `"No Active Missions"` (`cycle.platform` missing in response) | `createMissionCM` ignores `platform`; non-premium grant mismatch |
| **Spaced Revision** | **No student UI** | UI exists, but submits via `/attempts/:id/submit` (404) | Active `revision.controller.js` leaks answers, skips grading, mismatches scheduler `'notified'` |
| **News & Notifications** | Admin News CRUD only; no student notifications view | News + Notifications screens implemented | `news.service.js` sends notifications to web students too |

---

## 4. Highest-Impact Functional Improvements (Ranked)

1. **Fix Auth Boundaries & Password Reset (P0)**: Restrict `POST /api/auth/signup` to `role = 'student'`, require `req.isTrustedApp` (`APP_API_KEY`) for device-limit bypass in `auth.controller.js`, remove/disable dead `/auth/login/verify-otp` expectations or implement real login OTP + `reset-password`, and support `branchId` at signup and in Mobile `BranchSelectionScreen`.
2. **Make Payment Approval Atomic & Fix Mobile Checkout (P0)**: Move entitlement granting (`has_full_premium`, `active_plan_id`, `plan_expiry`, `purchases`, SSE broadcast) into a transactional `PUT /api/payment-requests/:id` handler, add `GET /api/payment-requests/my` + `DELETE /api/payment-requests/:id`, and fix Mobile `submitPaymentProof` to pass integer `duration` and real plan/settings data.
3. **Repair Exam Persistence, Review Security & Revision Flow (P0/P1)**: Persist `answers`, `score`, `correct_count`, `xp_earned`, `submitted_at` on `exam_attempts` with `SELECT ... FOR UPDATE`; block `/review` while `status === 'active'`; remove `MockData` fallback on Mobile exam errors; unify `src/modules/revision/revision.controller.js` with `controllers/revisionController.js` (`'notified'` status, server-side grading, no leaked answers on `/start`).
4. **Fix SSE Auth, Access Request Lifecycle & Admin Navigation (P1)**: Allow JWT `?token=` validation for `/realtime/stream`, add missing columns/PUT endpoint for `access_requests`, mount missing Admin/CM sidebar tabs (`HierarchyBuilder`, `AdminPlacementMissionTab`, `AdminAccessRequestsTab`), and replace hardcoded mock dashboard metrics with real DB aggregations.
