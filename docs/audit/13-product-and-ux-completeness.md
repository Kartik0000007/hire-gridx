# 13 — Product & UX Completeness Audit

**Audit Scope:** Product clarity, onboarding flows, feature discoverability, business rule consistency (platform filtering, branch gating, freemium/premium entitlements), parity between `HireGridX/` (`APP_GAP_MATRIX.md`, `WEB_FEATURE_MAP.md`, `FIX_NOTES.md`) and actual Web/Mobile code, and prioritization of **Launch Essentials** vs **Optional Enhancements**.

---

## 1. Product Clarity & Onboarding Flows

### 1.1 Student Signup, OTP & Password Recovery
- **Web (`hire_grid/src/pages/student/StudentAuth.jsx`)**:
  - **Hardcoded Academic Branches (`lines 545-561`)**: Signup renders a static 7-item `<select>` (`Mechanical Engineering`, ..., `Computer Engineering/IT`, `Instrumentation & Control`) instead of querying `branches` from the backend (note: `GET /api/branches/active` is behind `authenticate` in `src/routes/api.routes.js:23`, so unauthenticated visitors cannot fetch live branches).
  - **Broken Login OTP Flow (`lines 163, 202, 283`)**: UI implements a 6-digit login OTP step calling `/auth/login/verify-otp` and `/auth/login/resend-otp`, which do not exist in `src/modules/auth/auth.routes.js` (present only in legacy `routes/authRoutes.js`).
  - **Dead "Forgot Password?" (`lines 621-627`)**: Renders a non-clickable `<span>` (`cursor: "default"`). Students locked out of their password on Web have zero self-service recovery.
  - **Google Login Missing**: Backend `/api/auth/google` exists, but neither Web nor Mobile exposes a Google Sign-In button.
- **Mobile (`HireGridX`)**:
  - **Mismatched Hardcoded Branches (`signup_screen.dart:25-33`)**: Lists 6 different branch strings (`Computer Engineering`, `Information Technology`, etc.) that do not match Web's 7 strings (`Computer Engineering/IT`) or the backend `branches` table (`General` seeded in `init.js`).
  - **Orphaned & Pre-Filled OTP Screen (`otp_verify_screen.dart:25-33`)**: `OtpVerifyScreen` pre-fills `'141099'` in `initState()` and is **not registered in `app_router.dart`**. `SignUpScreen` (`lines 74-81`) creates the account and immediately redirects to `/login` without email verification or onboarding to `/branch-selection`.
  - **Broken Forgot Password Flow (`forgot_password_screen.dart:32, 117`, `http_repositories.dart:129`)**: Calls `/auth/send-otp` (which emails a 6-digit OTP) but displays `"We have emailed a password reset link"` and offers only `"Back to Login"` — there is no OTP verification or new-password entry step.
  - **Non-Persisted Branch Onboarding (`branch_selection_screen.dart:47-58`)**: `_onContinue()` updates only the in-memory Riverpod `selectedBranchIdProvider` without calling `PUT /api/users/:id` or writing `SharedPreferences`, so branch selection resets on app restart.

### 1.2 Staff / Admin Access
- `AdminAuth.jsx` is shared between `admin` and `content_manager`, reachable via `/admin` or a subtle footer link `"श्री हरिवंश 💚"` on `StudentAuth.jsx:297`.
- **Blank-Email Super Admin Login (`AdminAuth.jsx:104-110`, `auth.service.js:145-169`)**: Email is marked `"Optional for Super Admin — leave blank"`. Leaving email blank tests the submitted password against all admin hashes and `config.admin.password`. While convenient for single-operator bootstrapping, this is non-standard and obscures accountability when multiple admins exist.

---

## 2. Discoverability & Navigation Completeness

- **Web Student Console (`StudentSidebar.jsx`, `StudentDashboard.jsx`)**:
  - Sidebar clearly groups `Dashboard`, `My Learning`, `Companies`, `Placement Missions`, `My Plans`, `Device & Security`, `Help & Support`.
  - **No Student News UI on Web**: `news` posts are intentionally restricted to mobile (`news.controller.js` / `news.routes.js` enforce `x-platform !== 'web'`), though this restriction is implicit rather than surfaced to Content Managers unless they read docs.
  - **Unmounted Admin Analytics**: `AdminPremiumAnalyticsTab.jsx` exists in `src/components/admin/` but is never mounted in `AdminDashboard.jsx` or `ContentManagerDashboard.jsx`.
- **Mobile Student App (`app_router.dart`, `app_shell_screen.dart`)**:
  - 5-tab `StatefulShellRoute` (`Home`, `Learn`, `Missions`, `Plans`, `Profile`), with `PopScope` returning non-Home tabs to `Home` before prompting exit.
  - **Dead UI Controls**:
    - `SettingsScreen` (`settings_screen.dart:61-139`): Email notifications, Screenshot blocker, and App Lock switches mutate local state only (not persisted or enforced); Theme tile is hardcoded `'Light'`; Language tile `onTap: () {}` does nothing.
    - `HelpSupportScreen` (`help_support_screen.dart:39-48`): `"Student Guide"` has `onTap: () {}`; `"Contact Us"` displays `"Support email copied"` without writing to clipboard.
    - `SignUpScreen` (`signup_screen.dart:268-277`): `"Terms & Conditions"` and `"Privacy Policy"` have no links/modals, and `_agreedToTerms` defaults to `true`.

---

## 3. Business Rule Consistency Audit

### 3.1 Platform Filtering (`web` | `app` | `both`)
- **Backend Enforcement (`platformMiddleware` + `platformHelper.js`)**: Consistent across 8 whitelisted tables (`companies`, `branches`, `hierarchy_nodes`, `modules`, `plans`, `revision_modules`, `exams`, `placement_mission_cycles`), including recursive ancestor checks so a child module under a `web`-only company is hidden from `app` and vice versa.
- **Content Manager RBAC (`platformHelper.js:244-277`)**: Enforces `allowed_platforms` (`all | web | app | both`) on writes.
- **Client Redundancy & Default Caveat**: Both Web (`isWebAllowedItem` in `StudentDashboard.jsx:2`) and Mobile (`http_repositories.dart`) also filter client-side. However, `platformMiddleware` treats requests *missing* `x-platform` as `"app"` (`platform.middleware.js:49`) for backward compatibility, meaning unheadered tools/scripts see `app` content rather than `web` or `both`.

### 3.2 Branch Gating
- **Inconsistency Between Signup Strings and Branch IDs (`PROD-M2-02`)**:
  - `users.branch` stores free-text branch names from hardcoded signup dropdowns (Web's 7 strings vs Mobile's 6 strings), while `v6` branch-based access control (`accessChecker.service.js:27-43`, `company_branch_mappings`, `content_branch_mappings`) resolves `users.branch_id` referencing `branches.id` (falling back to `General` when `branch_id` is `NULL`).
  - Because `StudentAuth` signup sends `branch` (string) without `branchId` (FK), newly signed-up students have `branch_id = NULL` until they switch branches in Profile, silently falling back to `General`!

### 3.3 Freemium vs. Premium & Payment Workflow
- **Web (`accessControl.js` + `StudentPlansView.jsx` + `PremiumPurchaseView.jsx`)**:
  - Evaluates free/demo (excluding companies), explicit `granted_*_access` maps, `purchased_companies`, `has_full_premium`, and `active_plan_id` with expiry checks.
  - Fetches live payment QR, UPI/phone, and bank details from `settings/payment` and per-plan overrides, and submits the exact plan `amount` & `duration` to `POST /api/payment-requests`.
- **Mobile (`PlansScreen`, `PaymentMethodScreen`, `SubscriptionsHistoryScreen`, `http_repositories.dart`)**:
  - **Broken Payment & Subscription Flow (`PROD-M2-01`)**:
    1. `PaymentMethodScreen` (`lines 112, 158, 175, 196-206`) ignores the selected `PlanModel` and `settings/payment` completely — hardcoding `₹199`, `hiregridx@okhdfcbank`, a generic QR icon, and a fake screenshot tap that sets `'payment_proof.jpg'` without opening an image picker.
    2. `HttpPlanRepository.submitPaymentProof` (`http_repositories.dart:892-903`) ignores `screenshotPath` and submits hardcoded `amount: 1499`, `itemName: 'Premium Plan Access'`, `duration: '3 months'` regardless of which `planId` was selected!
    3. `SubscriptionsHistoryScreen` (`lines 46-75`) hardcodes `"ACTIVE PLAN: Premium Access (3 Months)"` / `"Renews in 42 Days"` for every user, while its payment history call (`GET /api/payment-requests`) fails with **403 Forbidden** because `api.routes.js:77` restricts `GET /api/payment-requests` to `authorize("admin")`.

### 3.4 Device-Limit Business Rule Drift
- `users` table initializes `max_devices DEFAULT 1`, `v9` alters it to `DEFAULT 999`, and `auth.service.js:194-205` bypasses device limits for mobile app sessions (`bypassDeviceLimit = isTrustedApp || isApp || platform === "app"`), while Web enforces `max_devices` and logs `device_requests`. Note that `auth.controller.js:21-26` treats any caller sending `x-platform: app` or `x-client-platform: android` as `isApp = true`, undermining `APP_API_KEY` strictness (also flagged for Security).

---

## 4. Documentation Parity: `APP_GAP_MATRIX.md`, `WEB_FEATURE_MAP.md` & `FIX_NOTES.md` vs. Actual Code

| Document Claim | Actual Code Reality | Verdict |
|---|---|---|
| `APP_GAP_MATRIX.md`: Full payment proof flow (UPI/QR, UTR, screenshot upload, pending state) & real plan entitlements | `PaymentMethodScreen` hardcodes `₹199`, `hiregridx@okhdfcbank`, fake QR icon, fake screenshot upload; `HttpPlanRepository` submits hardcoded `1499`; `GET /payment-requests` returns 403 for students; `SubscriptionsHistoryScreen` hardcodes active plan banner. | **Contradicted (`DOC-M2-02`)** |
| `WEB_FEATURE_MAP.md` §2.1: Dashboard shows real enrolled courses, attempted tests, average score, XP, rank, and empty states for branch modules | `StudentDashboardView.jsx:64-99` shows non-zero hardcoded fallbacks (`testsTaken ?? 3`, `avgScore ?? 1`, `xp || 10`, `"#342"`), static `todayGoals`, and hardcoded CS subjects (`Data Structures 75%`, `Algorithms 60%`, `OS 40%`, `DBMS 55%`). | **Contradicted (`PROD-M2-03`)** |
| `WEB_FEATURE_MAP.md` §3: Mobile keeps dark-only theme ("Light mode theme toggle (kept dark-only matching system token design)") | `app_providers.dart:28` defaults to `ThemeMode.light`, and `LoginScreen`, `SignUpScreen`, and `DashboardScreen` all render working Light/Dark toggles (while `SettingsScreen:88` hardcodes `"Light"`). | **Contradicted (`DOC-M2-02`)** |
| `HireGridX/README.md` §29 screens: Includes "4. OTP Verification Screen", "5. Forgot Password Screen", "23. Device Management" | `OtpVerifyScreen` is unrouted & pre-fills `141099`; `ForgotPasswordScreen` has no OTP/new-password step; no standalone `/devices` screen exists in `app_router.dart`. | **Partially Inaccurate (`DOC-M2-02`)** |
| `FIX_NOTES.md`: `flutter analyze` 0 errors, `flutter test` 100% passed, branch hierarchy & splash fixes | Branch hierarchy routes (`/hierarchy-nodes`, `/modules`) and `PopScope` in `AppShellScreen` are implemented in code; runtime test/build execution is `NOT VERIFIED` here (Flutter SDK absent). | **Structure Confirmed / Runtime `NOT VERIFIED`** |

---

## 5. Launch Essentials vs. Optional Enhancements

### Launch Essentials (Must Fix Before Production Release)
1. **Unify & Repair Auth/Recovery Flows (`PROD-M2-04`)**:
   - Align `StudentAuth.jsx` login OTP expectations with `src/modules/auth/` (either port `/login/verify-otp` & `/login/resend-otp` cleanly or remove dead client OTP branches).
   - Implement real end-to-end Forgot Password / Reset Password flows on both Web and Mobile (`send-otp` -> `verify-otp` -> `reset-password` endpoint).
   - Wire `OtpVerifyScreen` (remove hardcoded `'141099'`) or remove dead screen if signup is unverified; persist `BranchSelectionScreen` selection to `PUT /api/users/:id` (`branch_id`).
2. **Fix Mobile Monetization & Student Payment History (`PROD-M2-01`)**:
   - Bind `PaymentMethodScreen` to the selected `PlanModel` and `GET /api/settings/payment` (real price, QR, UPI, bank details).
   - Implement real screenshot upload (student-accessible presigned/upload endpoint + image picker) or make screenshot optional cleanly.
   - Add a student-scoped `GET /api/payment-requests/my` (or allow students to read only `WHERE user_id = req.user.id`) and bind `SubscriptionsHistoryScreen` to `currentUserProvider`.
3. **Eliminate Hardcoded/Mock Data in Live Dashboards (`PROD-M2-03`, `ARCH-M2-08`)**:
   - Replace `StudentDashboardView.jsx` static subjects & non-zero fallback stats (`3`, `1%`, `10 XP`, `#342`) with real backend telemetry (`0` / `--` when empty).
   - Replace `AdminSystemHealthTab.jsx` hardcoded top students & mock activity list with real API queries.
   - Fix `ContentManagerDashboard.jsx` initial `questionsCount` (`11932` -> `0` / fetched count).
4. **Fix Branch Signup-to-Access Mapping (`PROD-M2-02`)**:
   - Expose a public `GET /api/branches/public` (or allow unauthenticated `GET /api/branches/active` for platform) so Web & Mobile signup forms populate real active branches and bind `users.branch_id` on signup.
5. **Render Question Diagrams (`svg_code`) on Mobile (`ARCH-M2-06`)**:
   - Wire `flutter_svg` (already in `pubspec.yaml`) to render `QuestionModel.svgCode` in `ExamScreen` and `ExamResultScreen` so diagram-based technical/aptitude questions are solvable on mobile.
6. **Resolve Infrastructure & Security Blockers (cross-ref `12-devops-deployment-and-ops.md` & `18-security-audit.md`)**:
   - Fix `helmetOptions` -> `helmetConfig` in `src/app.js`; remove hardcoded secret/admin fallbacks in `env.js`; configure persistent R2 storage (`STORAGE_PROVIDER=s3`); unify `keep_alive.yml` URL; add CI build/lint/test gates.

### Optional Enhancements (Post-Launch Roadmap)
1. **Google OAuth UI Integration**: Mount Google Sign-In buttons on Web & Mobile against existing `POST /api/auth/google`.
2. **Real-Time Student News on Web**: Optionally enable `news_posts` feed on Web Student Dashboard if desired beyond mobile.
3. **Admin Premium Analytics Tab**: Wire `AdminPremiumAnalyticsTab.jsx` to real `purchases` / `payment_requests` aggregations and mount it in `AdminDashboard.jsx`.
4. **Mobile Settings & Support Polish**: Wire `SettingsScreen` toggles (`SharedPreferences` + `ScreenSecurityService` + biometric lock), implement `Language` selector or remove placeholder, add `Clipboard.setData` + real Student Guide content in `HelpSupportScreen`, and add Terms/Privacy viewer dialogs on `SignUpScreen`.
5. **Web Dedicated 404 & Public Landing/Legal Pages**: Replace catch-all redirect with an informative 404 page and add `/terms`, `/privacy`, and `/support` pages.
