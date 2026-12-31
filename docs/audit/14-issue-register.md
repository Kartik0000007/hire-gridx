# 14 — Master Unified Issue Register

**Repository:** `HireGrid_WebVersion/` (`hire_grid/`, `hire_grid_backend/`, `HireGridX/`, `.github/`)  
**Audit Date:** 2026-12-26  
**Audit Mode:** Strict Audit-Only (non-destructive static source/config/schema inspection + isolated syntax/unit checks; zero `.env` reads, zero secret values, zero exploit payloads)  
**Total Canonical Confirmed Issues:** **100** (`19 P0` · `43 P1` · `36 P2` · `2 P3`)

---

## 1. 14-Category Coverage Summary

Every confirmed issue is normalized strictly into the 14 required R5 categories (`FUNC`, `SEC`, `UI`, `UX`, `RESP`, `ARCH`, `DATA`, `PERF`, `A11Y`, `SEO`, `QA`, `OPS`, `DOC`, `PROD`). Overlapping draft issues from M1–M5 were deduplicated by root cause into a single canonical entry while preserving full `Source Report / Draft ID` links and a complete traceability table in Section 16.

| Category | Scope | P0 | P1 | P2 | P3 | Total | Status / Coverage Explanation |
|---|---|---|---|---|---|---|---|
| `SEC` | Authentication, RBAC, IDOR, injection, headers, uploads, TLS, secrets hygiene, supply chain | 8 | 6 | 6 | 0 | **20** | Fully audited statically (`18-security-audit.md`); live `npm audit`/pen-test marked `NOT VERIFIED`. |
| `FUNC` | End-to-end student/staff/admin workflows, payments, exams, missions, revision, client state | 2 | 9 | 1 | 0 | **12** | Fully audited via route/DTO/state tracing (`04`, `05`, `06`); live execution `NOT VERIFIED`. |
| `DATA` | PostgreSQL schema, transactions, locks, migrations, foreign keys, indexes | 2 | 2 | 2 | 0 | **6** | Fully audited via `init.js` & `migrations/*.sql` (`07`); live DB `EXPLAIN` `NOT VERIFIED`. |
| `ARCH` | Dual backend trees, resilience/timeouts, error envelopes, frontend monoliths & shims | 0 | 2 | 4 | 0 | **6** | Fully audited (`01`, `05`, `06`). |
| `PERF` | Caching, queries/N+1, Vite chunking, assets, polling, mobile image/font loading | 0 | 3 | 4 | 0 | **7** | Statically audited (`08`); runtime Web Vitals, build size & `k6` `NOT VERIFIED`. |
| `UI` | Visual tokens, Tailwind v4 `@theme`, light/dark theme contrast, operator & mobile UI | 3 | 2 | 2 | 1 | **8** | Statically audited (`02`); live rendered pixels `NOT VERIFIED`. |
| `UX` | Search bars, sidebar navigation, branch onboarding, labels, confirmation dialogs | 0 | 3 | 2 | 0 | **5** | Statically audited (`02`, `04`, `13`); overlapping mock/dead-CTA items tracked in `PROD`/`FUNC`. |
| `RESP` | 320px–1920px viewport overflow, breakpoints, mobile nav/drawers, orientation & sheets | 1 | 3 | 2 | 1 | **7** | Statically audited via CSS/layout geometry (`03`); live 9-viewport browser check `NOT VERIFIED`. |
| `A11Y` | WCAG 2.2 AA dialogs, keyboard nav, labels, contrast math, landmarks, reduced motion, targets | 0 | 5 | 3 | 0 | **8** | Statically audited (`09`); live browser AT/screen-reader pass `NOT VERIFIED`. |
| `SEO` | Public metadata, `robots.txt`/`sitemap.xml`, private `noindex`, CSR crawlability | 0 | 1 | 2 | 0 | **3** | Statically audited (`10`); live crawler/Search Console `NOT VERIFIED`. |
| `QA` | Automated test coverage, DB-mutating test hazards, fragile mobile tests, `k6`, `scripts/` | 2 | 1 | 3 | 0 | **6** | Executed safe syntax/unit checks (`11`); DB/browser/Flutter tests `NOT VERIFIED`. |
| `OPS` | Env docs, keep-alive URL mismatch, CI/CD gates, ephemeral uploads, backups, observability | 0 | 5 | 1 | 0 | **6** | Statically audited (`12`, `07`). |
| `DOC` | `README.md`, `APP_GAP_MATRIX.md`, `WEB_FEATURE_MAP.md` parity drift | 0 | 0 | 2 | 0 | **2** | Audited against source (`12`, `13`). |
| `PROD` | Mock dashboard telemetry, mobile SVG gap, dead settings/support controls, 404/legal | 1 | 1 | 2 | 0 | **4** | Audited (`01`, `02`, `04`, `12`, `13`). |
| **TOTAL** | **All 14 Categories Active (Zero Excluded)** | **19** | **43** | **36** | **2** | **100** | Every category has >= 2 confirmed issues. |

---

## 2. Security Issues (`SEC-001` – `SEC-020`)

### `SEC-001`
1. **ID:** `SEC-001`
2. **Category:** `SEC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Public User Registration (`POST /api/auth/signup`) & Email Verification
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/auth/auth.routes.js:8`, `hire_grid_backend/src/modules/auth/auth.controller.js:5-16`, `hire_grid_backend/src/modules/auth/auth.service.js:23-74`, `hire_grid_backend/src/modules/auth/auth.repository.js:76-105`
8. **Observed Evidence:** `auth.service.js:23` reads `role = "student"` from `req.body` and branches on `role` (`lines 28-36`) to insert into `users`, `content_managers`, or `admin_users` (`lines 60-68`), immediately issuing a signed JWT containing that `role` (`line 70`). `createStudent()` also sets `email_verified = TRUE` immediately without checking OTP verification.
9. **Reproduction Steps / Static Inspection Path:** Inspect `auth.routes.js:8` (no auth/role middleware) -> `auth.controller.js:6` -> `auth.service.js:23-74` -> `auth.repository.js:81-105`.
10. **Expected vs. Actual Behavior:** Expected: Public signup only creates unverified/verified `student` accounts in `users`. Actual: Any unauthenticated caller can submit `role: "admin"` or `"content_manager"` and receive an active privileged JWT.
11. **Impact:** Complete unauthenticated takeover of Super Admin and Content Manager privileges, student PII, payment settings, and exam content.
12. **Root Cause:** Client-supplied `req.body.role` trusted directly on a public registration route.
13. **Recommended Fix:** Hardcode `role = "student"` in `AuthService.signup()`, reject non-student roles with `403`, and restrict staff provisioning strictly to `admin`-authorized `POST /api/admin_users`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** `POST /api/auth/signup` with any privileged `role` returns `403` (or forces `student`), and integration tests verify unauthenticated callers cannot insert into `admin_users` or `content_managers`.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-01`); `04-functional-and-user-journeys.md` (`FUNC-M4-01`, `SEC-M4-01`)

### `SEC-002`
1. **ID:** `SEC-002`
2. **Category:** `SEC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Backend HTTP Security Headers & CSP (`helmet`)
7. **File Path & Line Numbers:** `hire_grid_backend/src/app.js:10,25`, `hire_grid_backend/src/config/security.js:3-23`, `hire_grid_backend/src/config/index.js:4,49`
8. **Observed Evidence:** `src/app.js:10` destructures `{ helmetOptions } = require("./config/security")` and passes `helmetOptions` to `helmet(helmetOptions)` at line 25, while `src/config/security.js:21-23` exports `{ helmetConfig }` only (`helmetOptions` is `undefined`). Additionally, `security.js:7-8` allows `'unsafe-inline'` and `'unsafe-eval'` in `scriptSrc`.
9. **Reproduction Steps / Static Inspection Path:** Compare `src/app.js:10,25` against `src/config/security.js:21-23`.
10. **Expected vs. Actual Behavior:** Expected: Express applies the configured CSP (`frameAncestors: ["'none'"]`, `objectSrc: ["'none'"]`) and `crossOriginResourcePolicy`. Actual: `helmet(undefined)` ignores `security.js` and falls back to generic Helmet defaults.
11. **Impact:** Custom CSP, clickjacking (`frame-ancestors 'none'`), and resource-isolation policies are disabled in production; `'unsafe-inline'`/`'unsafe-eval'` also weaken XSS defense.
12. **Root Cause:** Export/import identifier mismatch (`helmetConfig` vs `helmetOptions`) between `security.js` and `app.js`.
13. **Recommended Fix:** Export `helmetOptions` cleanly from `security.js` (or mount `helmetConfig` from `./config`), remove `'unsafe-inline'` and `'unsafe-eval'` from `scriptSrc`, and test emitted `Content-Security-Policy` headers.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** API HTTP responses include the configured CSP with `frame-ancestors 'none'` and no `'unsafe-eval'`/`'unsafe-inline'` in `script-src`.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-02`); `01-architecture-and-inventory.md` (`ARCH-M2-02`)

### `SEC-003`
1. **ID:** `SEC-003`
2. **Category:** `SEC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** JWT Signing/Verification & Super Admin Bootstrap / Login
7. **File Path & Line Numbers:** `hire_grid_backend/src/config/env.js:10,12,18-19`, `hire_grid_backend/src/middlewares/auth.middleware.js:6-10`, `hire_grid_backend/src/modules/auth/auth.service.js:13-20,141-214`, `hire_grid_backend/src/database/init.js:469-481`, `hire_grid/src/pages/admin/AdminAuth.jsx:104-110`
8. **Observed Evidence:** `env.js:12` assigns a hardcoded fallback string for `JWT_SECRET` (rendering `if (!JWT_SECRET)` dead in `auth.middleware.js:7` and `auth.service.js:14`). `env.js:18-19` hardcodes default `ADMIN_EMAIL` and `ADMIN_PASSWORD` strings seeded on boot (`init.js:469-481`) and accepted as a master password override (`password === config.admin.password`) for any admin account—even with blank email (`auth.service.js:148-170`, advertised in `AdminAuth.jsx:104-110`).
9. **Reproduction Steps / Static Inspection Path:** Inspect `env.js:10-19` -> `auth.middleware.js:6-10` -> `auth.service.js:141-214` -> `init.js:469-481` -> `AdminAuth.jsx:104-110`.
10. **Expected vs. Actual Behavior:** Expected: Server fails closed at boot if `JWT_SECRET` is missing/weak; zero hardcoded admin passwords or email-less login backdoors. Actual: Hardcoded fallback secrets permit token forgery and Super Admin compromise if env vars are unset or defaults remain.
11. **Impact:** Total authentication bypass and Super Admin takeover.
12. **Root Cause:** Insecure default fallback literals in `env.js` and legacy global password-override loop in `auth.service.js`.
13. **Recommended Fix:** Remove all hardcoded secret/password fallbacks from `env.js` and `auth.service.js`; fail startup when `JWT_SECRET` is missing or `< 32` chars; require explicit email and per-user `bcrypt` verification on all admin logins; move initial admin seeding to an explicit CLI/one-time setup.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** Update `AdminAuth.jsx` to require email for Super Admin login.
16. **Acceptance Criteria:** Server refuses production startup without strong `JWT_SECRET`; zero hardcoded secrets/passwords in repo; admin login enforces email + `bcrypt` hash verification.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-03`); `12-devops-deployment-and-ops.md` (`OPS-M2-01` partial); `13-product-and-ux-completeness.md` (§1.2)

### `SEC-004`
1. **ID:** `SEC-004`
2. **Category:** `SEC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Question Bank Access Control, Answer Keys & Branch Isolation (`cacheResponse` middleware)
7. **File Path & Line Numbers:** `hire_grid_backend/src/middlewares/cache.middleware.js:14-48`, `hire_grid_backend/src/routes/api.routes.js:51,54,61,86`, `hire_grid_backend/src/modules/modules/modules.service.js:34-97`, `hire_grid_backend/src/modules/companies/companies.service.js:17`
8. **Observed Evidence:** `getCacheKey(req)` (`cache.middleware.js:14-21`) builds `cache:${platform}:${roleGroup}:${url}` where `roleGroup` is `"student"` for all non-staff users, omitting `userId` and `branchId`. `api.routes.js:54` runs `cacheResponse(60000)` before `getModuleQuestions` (which checks paywall/branch access and conditionally includes `correctAnswerIndex`), and lines 51, 61, 86 run `cacheResponse(30000)` on branch-filtered `/modules`, `/companies`, and `/hierarchy-nodes`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `api.routes.js:51-86` -> `cache.middleware.js:14-48` -> `modules.service.js:34-97`.
10. **Expected vs. Actual Behavior:** Expected: Per-user authorization and branch filtering execute before serving responses, and caches partition by user/branch/entitlement. Actual: One entitled/completed student's cached `200 OK` response (including `correctAnswerIndex` or Branch A data) is served to unauthorized/free or Branch B students for 30–60s.
11. **Impact:** Bypass of paywall (`verifyUserItemAccess`), branch isolation (`verifyBranchAccess`), and hidden exam answer keys (`includeCorrectAnswers`).
12. **Root Cause:** Route-level caching middleware executes ahead of authorization/branch filtering using an under-scoped cache key.
13. **Recommended Fix:** Remove `cacheResponse` from `GET /modules/:id/questions`, `GET /modules`, `GET /companies`, and `GET /hierarchy-nodes` (or scope keys strictly by `userId`/`branchId` + entitlement after authorization).
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** Coordinate with `PERF-001` for bounded cache unification.
16. **Acceptance Criteria:** Free/unentitled students get `403` on locked `/modules/:id/questions` immediately after an entitled user's request; students in different branches never share cached catalogs.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-04`); `08-performance-audit.md` (`PERF-M1-01`); `06-backend-and-api-quality.md` (`BE-M4-05`, `BE-M4-08`, `PERF-M4-01`)

### `SEC-005`
1. **ID:** `SEC-005`
2. **Category:** `SEC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Dynamic Filtering & Sorting (`applyQueryModifiers`, `getQuestionsAdmin`)
7. **File Path & Line Numbers:** `hire_grid_backend/src/utils/queryBuilder.js:144-207`, `hire_grid_backend/src/modules/modules/modules.repository.js:234-255`
8. **Observed Evidence:** `queryBuilder.js:148-169` interpolates arbitrary `where_<field>` key names directly into `${dbField} ${sqlOp} $N`, and lines 197-206 interpolate `reqQuery.orderBy` and `reqQuery.orderDir` directly into `ORDER BY ${dbField} ${dir}`. `modules.repository.js:234-249` repeats the same `where_<field>` interpolation (`q.${colName}`).
9. **Reproduction Steps / Static Inspection Path:** Inspect `queryBuilder.js:144-207` and `modules.repository.js:234-255`, plus callers in `companies`, `modules`, `plans`, `users`, `misc`.
10. **Expected vs. Actual Behavior:** Expected: Only allowlisted column identifiers and `ASC`/`DESC` directions are permitted in SQL fragments. Actual: Unvalidated client query strings are concatenated into `WHERE` and `ORDER BY` clauses.
11. **Impact:** Authenticated SQL injection across core endpoints, risking unauthorized DB data extraction or query DoS.
12. **Root Cause:** Missing column-identifier allowlist and sort-direction validation in dynamic query helpers.
13. **Recommended Fix:** Enforce explicit per-table field allowlists mapping API fields to fixed SQL identifiers, validate `orderDir` strictly against `["ASC", "DESC"]`, and return `400 Bad Request` on invalid keys.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** Confirm all legitimate `where`/`orderBy` fields used by `src/firebase.js` callers are in the allowlists.
16. **Acceptance Criteria:** Non-allowlisted `where_*`, `orderBy`, or `orderDir` values return `400` and never enter SQL strings.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-05`); `06-backend-and-api-quality.md` (`BE-M4-03`, `SEC-M4-02`)

### `SEC-006`
1. **ID:** `SEC-006`
2. **Category:** `SEC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Google OAuth Sign-In (`POST /api/auth/google`)
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/auth/auth.service.js:253-286`
8. **Observed Evidence:** `googleLogin` calls `https://oauth2.googleapis.com/tokeninfo?id_token=${credential}` (without URL encoding) and checks only `if (!email || !googleId)`, omitting validation of `payload.aud`, `payload.iss`, and `payload.email_verified`, and auto-links to existing accounts (`linkGoogleAccount`).
9. **Reproduction Steps / Static Inspection Path:** Inspect `auth.service.js:253-286`.
10. **Expected vs. Actual Behavior:** Expected: Backend verifies `aud` matches HireGrid's Google OAuth Client ID(s), `iss` is Google, and `email_verified === true`. Actual: Valid Google ID tokens issued for unrelated third-party apps are accepted and linked to matching local emails.
11. **Impact:** Cross-application token confusion and unauthorized account takeover.
12. **Root Cause:** Missing `aud`, `iss`, and `email_verified` verification on Google ID token claims.
13. **Recommended Fix:** Replace `tokeninfo` fetch with `google-auth-library` `OAuth2Client.verifyIdToken` pinned to configured `GOOGLE_CLIENT_ID`(s), require `email_verified === true` and valid `iss`, and verify account-linking policy.
14. **Estimated Effort:** `S` (2 hours)
15. **Dependencies:** Configure `GOOGLE_CLIENT_ID` in backend environment variables.
16. **Acceptance Criteria:** Tokens with mismatched `aud`, invalid `iss`, or unverified email are rejected with `401`.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-06`)

### `SEC-007`
1. **ID:** `SEC-007`
2. **Category:** `SEC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Device-Limit Enforcement & App Trust Verification (`platformMiddleware`, `AuthController`, `DioClient`)
7. **File Path & Line Numbers:** `hire_grid_backend/src/middlewares/platform.middleware.js:46-64`, `hire_grid_backend/src/modules/auth/auth.controller.js:20-31,67-78`, `hire_grid_backend/src/modules/auth/auth.service.js:211-225,297-311`, `HireGridX/lib/core/network/dio_client.dart:29-30`
8. **Observed Evidence:** `platform.middleware.js:46` defaults missing `x-platform` headers to `"app"` while requiring `APP_API_KEY` for `req.isTrustedApp`. `auth.controller.js:20-30,67-77` bypasses that by setting `isApp = req.platform === "app" || req.headers?.["x-platform"]?.trim()?.toLowerCase() === "app" || ... || req.isTrustedApp === true` and passing `isTrustedApp: isApp` to `authService.login`/`googleLogin`. Meanwhile `dio_client.dart:29` embeds `APP_API_KEY` via `--dart-define`.
9. **Reproduction Steps / Static Inspection Path:** Trace `platform.middleware.js:46-64` -> `auth.controller.js:20-31,67-78` -> `auth.service.js:211-225`.
10. **Expected vs. Actual Behavior:** Expected: Device-limit bypass requires verified app trust (`req.isTrustedApp === true`, ideally Play Integrity/App Attest). Actual: Omitting `x-platform` or spoofing `x-platform: app` / `x-client-platform: android` bypasses `max_devices` enforcement.
11. **Impact:** Complete bypass of account-sharing / device-limit controls.
12. **Root Cause:** `AuthController` equates unauthenticated platform headers/defaults with `isTrustedApp`.
13. **Recommended Fix:** Require `req.isTrustedApp === true` strictly in `auth.controller.js` (remove `req.platform === "app"` and header fallbacks), stop defaulting missing `x-platform` to trusted mobile bypass, and plan migration from static `APP_API_KEY` to Play Integrity / App Attest.
14. **Estimated Effort:** `M` (3 hours)
15. **Dependencies:** Mobile build config (`APP_API_KEY` `--dart-define`) and `FUNC-008`.
16. **Acceptance Criteria:** Login requests without valid trusted key/attestation enforce `max_devices` even when `x-platform` is omitted or set to `app`.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-07`); `04-functional-and-user-journeys.md` (`FUNC-M4-03`, `FUNC-M4-04`)

### `SEC-008`
1. **ID:** `SEC-008`
2. **Category:** `SEC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Authorization & Ownership Boundaries Across `/api/*` Endpoints (IDOR / RBAC / Privilege Separation)
7. **File Path & Line Numbers:** `hire_grid_backend/src/routes/api.routes.js:37,59,92,94,117,127,130,139`, `hire_grid_backend/src/modules/users/users.service.js:12-95,117-130`, `hire_grid_backend/src/modules/users/users.controller.js:13-23`, `hire_grid_backend/src/modules/misc/misc.service.js:158-179`, `hire_grid_backend/src/modules/plans/plans.service.js:258-283`, `hire_grid_backend/src/modules/exam-attempts/exam-attempts.service.js:455-516`
8. **Observed Evidence:** (a) `GET /users/:id` lacks student ownership check; (b) `GET /purchases` lacks `authorize("admin")` or `WHERE user_id = $1`, returning all users' purchases; (c) `POST /gate/branches`, `POST /gate/papers`, `POST /parse-mcq` lack `authorize("admin", "content_manager")`; (d) `POST /scores` (`submitScoreDirect`) omits `verifyUserItemAccess` & `checkItemPlatformAccess` (and bypasses timed exam attempts); (e) `PUT /users/:id` lets `content_manager` grant `hasFullPremium`, `activePlanId`, `planExpiry`, `granted*Access`, `maxDevices` and accepts unvalidated dotted keys (`parentKey.childKey`); (f) `POST /payment-requests`, `/access-requests`, `/device-requests` trust client-supplied `userId` and `status`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `api.routes.js` route guards and the referenced controller/service methods.
10. **Expected vs. Actual Behavior:** Expected: Least-privilege RBAC and ownership assertions on every endpoint and sensitive user attribute. Actual: Any authenticated student can read other users' profiles/purchases, mutate GATE tables, invoke Gemini parsing, score locked modules, and forge request `userId`/`status`; Content Managers can grant premium subscriptions.
11. **Impact:** Cross-user PII and purchase disclosure, financial/entitlement tampering, unauthorized catalog modification, and Gemini AI quota abuse.
12. **Root Cause:** Omitted route-level `authorize()` middleware, missing ownership checks, and broad `content_manager` update rights in `UsersService.updateUser`.
13. **Recommended Fix:** Add `authorize` guards at route level, enforce `id === req.user.id || admin` on `GET /users/:id` and `GET /purchases`, restrict premium/device user mutations to `admin` only, block `__proto__`/`constructor`/`prototype` keys, derive `userId` from `req.user.id` and force `status = "pending"` on request creation, and retire/gate `POST /scores`.
14. **Estimated Effort:** `L` (1 day)
15. **Dependencies:** Confirm `content_manager` read-only vs edit scope on `ContentManagerDashboard`.
16. **Acceptance Criteria:** Automated RBAC/IDOR tests verify `403`/`400` for students on staff routes, cross-user `/users/:id` & `/purchases`, locked `/scores`, and for `content_manager` attempting premium/device grants.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-08`); `06-backend-and-api-quality.md` (`BE-M4-03`, `BE-M4-01`, `SEC-M4-01`)

### `SEC-009`
1. **ID:** `SEC-009`
2. **Category:** `SEC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Spaced-Repetition Revision Tests (`POST /api/revisions/start/:topicId`, `POST /api/revisions/submit`)
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/revision/revision.controller.js:433-534`
8. **Observed Evidence:** `startRevisionTest` (`lines 445-457`) returns `correctOption`, `correctAnswerIndex`, and `explanation` to the student before the test begins. `submitRevisionTest` (`lines 465-490`) writes client-submitted `req.body.score` directly to `user_revision_attempts` without grading `answers`, and interpolates `stageCol` dynamically.
9. **Reproduction Steps / Static Inspection Path:** Inspect `revision.controller.js:433-534`.
10. **Expected vs. Actual Behavior:** Expected: Answers are withheld until submission and scores are graded server-side. Actual: Answers leak on start and scores are trusted from the client.
11. **Impact:** Complete integrity failure of spaced-repetition testing and topic completion status.
12. **Root Cause:** Client-trusted grading in modular `revision.controller.js` (diverging from legacy `controllers/revisionController.js`).
13. **Recommended Fix:** Strip `correctOption`, `correctAnswerIndex`, and `explanation` from `startRevisionTest`, store selected question IDs server-side, validate stage enum strictly, and compute `score` server-side in `submitRevisionTest`.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** Coordinate with `FUNC-007` and `ARCH-001`.
16. **Acceptance Criteria:** `/revisions/start/:topicId` returns zero answer keys; `/revisions/submit` ignores client `score` and grades from DB `questions`.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-09`); `06-backend-and-api-quality.md` (`BE-M4-05`)

### `SEC-010`
1. **ID:** `SEC-010`
2. **Category:** `SEC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Question Diagram & Markdown Rendering (`SvgDiagram.jsx`, `MathText.jsx`, `parse-mcq`)
7. **File Path & Line Numbers:** `hire_grid/src/components/common/SvgDiagram.jsx:40-71,135-141`, `hire_grid/src/components/common/MathText.jsx:7-11,21,35-38`, `hire_grid_backend/src/modules/parser/parser.service.js:90`
8. **Observed Evidence:** `SvgDiagram.jsx:138` injects raw/base64 SVG via `dangerouslySetInnerHTML` without `DOMPurify.sanitize`. `MathText.jsx:9,36` configures Mermaid with `securityLevel: "loose"` and renders SVG via `dangerouslySetInnerHTML` without sanitization. `parser.service.js:90` embeds raw text into the Gemini prompt generating `svg_code`. Additionally, `SvgDiagram.jsx:40-71` (`CircuitikzDiagram`) appends `<script type="text/tikz">` for `tikzjax`, which is never loaded.
9. **Reproduction Steps / Static Inspection Path:** Inspect `SvgDiagram.jsx:40-71,130-141`, `MathText.jsx:7-38`, `parser.service.js:90`.
10. **Expected vs. Actual Behavior:** Expected: All dynamic SVG/Mermaid markup is sanitized (`DOMPurify`), Mermaid runs in `strict` mode, and circuit diagrams render safely. Actual: Unsanitized `<svg>` and `loose` Mermaid output can execute scripts in browser DOMs, and Circuitikz renders blank boxes.
11. **Impact:** Stored XSS vector threatening `localStorage` JWT theft (`SEC-018`) across student and admin browsers, plus broken circuit diagrams.
12. **Root Cause:** Missing `DOMPurify.sanitize` on SVG paths, unsafe `securityLevel: "loose"`, and missing `tikzjax` runtime.
13. **Recommended Fix:** Sanitize all SVG strings with `DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } })`, set Mermaid `securityLevel: "strict"`, sanitize AI-generated `svg_code` server-side, and pre-render Circuitikz to safe SVG/PNG.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Script/event-handler attributes in SVG or Mermaid blocks are stripped before DOM insertion; Circuitikz diagrams render or display clean fallback.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-10`); `05-frontend-code-quality.md` (`FE-M3-06`); `02-ui-ux-visual-audit.md` (`SvgDiagram`)

### `SEC-011`
1. **ID:** `SEC-011`
2. **Category:** `SEC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** File Upload Validation & Static Serving (`/api/storage/*`, `/uploads`)
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/storage/storage.routes.js:15-36,44-64`, `hire_grid_backend/src/services/storage.service.js:41-52,65-70`, `hire_grid_backend/src/app.js:58`
8. **Observed Evidence:** `/presigned-url` (`storage.routes.js:54-59`) runs `validateFile` only `if (fileSize)` is present. `storage.service.js:66` preserves client-supplied `path.extname(fileName)`. `multer` (`storage.routes.js:33-36`) has no `fileFilter` or magic-byte check, and `app.js:58` serves `/uploads` via `express.static`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `storage.routes.js:15-64` -> `storage.service.js:41-70` -> `app.js:58`.
10. **Expected vs. Actual Behavior:** Expected: MIME type and size validated unconditionally, extensions derived from verified MIME/magic bytes, and active files isolated from API origin. Actual: Omitting `fileSize` skips MIME validation, and arbitrary extensions (`.html`, `.svg`) can be stored and served from `/uploads`.
11. **Impact:** Stored XSS / arbitrary active-file hosting on the API origin and storage abuse.
12. **Root Cause:** Conditional validation check, trusting client filename extension, and missing `multer` `fileFilter`/headers.
13. **Recommended Fix:** Validate `fileType` and `fileSize` unconditionally; map allowed raster MIME types (`image/webp`, `image/png`, `image/jpeg`, `image/gif`) to fixed extensions; add `multer` `fileFilter` + magic-byte checks; serve `/uploads` with `X-Content-Type-Options: nosniff` (or host solely on isolated R2 domain).
14. **Estimated Effort:** `M` (2-3 hours)
15. **Dependencies:** Coordinate with `OPS-004` (Cloudflare R2 migration).
16. **Acceptance Criteria:** Requests missing `fileSize` or supplying disallowed MIME/extensions/magic bytes return `400`.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-11`)

### `SEC-012`
1. **ID:** `SEC-012`
2. **Category:** `SEC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Android Mobile Network & Certificate Trust (`HireGridX`)
7. **File Path & Line Numbers:** `HireGridX/android/app/src/main/AndroidManifest.xml:10-11`, `HireGridX/android/app/src/main/res/xml/network_security_config.xml:3-14`
8. **Observed Evidence:** `AndroidManifest.xml:10` sets `android:usesCleartextTraffic="true"` and `network_security_config.xml:3-8` configures `<base-config cleartextTrafficPermitted="true">` and `<certificates src="user" />`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `AndroidManifest.xml:10-11` and `network_security_config.xml:3-14`.
10. **Expected vs. Actual Behavior:** Expected: Release Android builds require HTTPS (`cleartextTrafficPermitted="false"`) and trust only system CAs (`<certificates src="system" />`). Actual: Global cleartext HTTP and user-installed CA certificates are permitted in production builds.
11. **Impact:** Exposes student credentials, bearer JWTs, `x-app-key`, and exam traffic to passive sniffing and MITM interception.
12. **Root Cause:** Local development network config placed in `src/main` instead of `src/debug`.
13. **Recommended Fix:** Set `android:usesCleartextTraffic="false"` and `<base-config cleartextTrafficPermitted="false">` with `<certificates src="system" />` in `src/main`; isolate localhost/emulator cleartext rules to `src/debug`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** Release APK manifest and `network_security_config.xml` block cleartext traffic and user CAs globally.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-12`)

### `SEC-013`
1. **ID:** `SEC-013`
2. **Category:** `SEC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** PostgreSQL / Neon Database TLS Verification
7. **File Path & Line Numbers:** `hire_grid_backend/src/config/database.js:13-15,31-33` (and legacy `hire_grid_backend/config/db.js:8-10,23`)
8. **Observed Evidence:** Both `DATABASE_URL` and host-based `pg.Pool` branches set `ssl: { rejectUnauthorized: false }`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `src/config/database.js:10-35`.
10. **Expected vs. Actual Behavior:** Expected: Production DB TLS validates server certificates (`rejectUnauthorized: true`). Actual: TLS certificate verification is disabled on all DB connections.
11. **Impact:** Exposes all DB traffic (user PII, bcrypt hashes, OTPs, exam data) to active MITM attacks.
12. **Root Cause:** Blanket `rejectUnauthorized: false` setting in `pg.Pool` initialization.
13. **Recommended Fix:** Set `rejectUnauthorized: true` (and supply trusted CA bundle if needed by provider) when SSL is enabled in production.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** Verify Neon/Render CA certificate chain in staging.
16. **Acceptance Criteria:** Production `pg.Pool` rejects invalid/untrusted database TLS certificates.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-13`)

### `SEC-014`
1. **ID:** `SEC-014`
2. **Category:** `SEC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** OTP Storage, Email Verification & Production Stdout Logging
7. **File Path & Line Numbers:** `hire_grid_backend/src/services/otp.service.js:44-127`, `hire_grid_backend/src/services/email.service.js:109-119,235-245`, `hire_grid_backend/src/modules/auth/auth.service.js:351-355`, `hire_grid_backend/src/modules/auth/auth.repository.js:76-82`
8. **Observed Evidence:** `otpService.saveOtp`/`verifyOtp` stores plaintext OTPs in `otps.otp` and compares with `!==`; `email.service.js:113-116,239-242` prints plaintext OTPs via `console.log` on any SMTP error regardless of `NODE_ENV` and returns `{ success: true, fallback: true }`; `auth.service.js:351-355` leaks registered vs unregistered email on `/verify-otp`; `createStudent()` sets `email_verified = TRUE` immediately.
9. **Reproduction Steps / Static Inspection Path:** Inspect `otp.service.js:44-127`, `email.service.js:109-119,235-245`, `auth.service.js:351-355`, `auth.repository.js:76-82`.
10. **Expected vs. Actual Behavior:** Expected: OTPs are hashed, never logged in production, required before setting `email_verified = TRUE`, and do not enumerate emails. Actual: Plaintext OTPs in DB and stdout logs, account enumeration on `/verify-otp`, and unverified signup activation.
11. **Impact:** OTP compromise via logs/DB, email enumeration, and unverified account creation.
12. **Root Cause:** Dual legacy/new OTP handling (`otps` vs `login_otps`), unguarded console fallback in `email.service.js`, and premature `email_verified = TRUE`.
13. **Recommended Fix:** Hash all OTPs with `bcrypt` or HMAC-SHA256 + `timingSafeEqual`; gate OTP fallback logging strictly to `NODE_ENV === "development"` (fail closed in prod if SMTP fails); return uniform errors on `/verify-otp`; require OTP verification before marking `email_verified = TRUE`.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** Coordinate with `FUNC-003` (Web/Mobile OTP & reset flows).
16. **Acceptance Criteria:** Zero plaintext OTPs in DB or production logs; `/verify-otp` produces uniform responses for unregistered emails and wrong codes.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-14`); `06-backend-and-api-quality.md` (`BE-M4-06` logging part); `12-devops-deployment-and-ops.md` (`OPS-M2-06` OTP part)

### `SEC-015`
1. **ID:** `SEC-015`
2. **Category:** `SEC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Backend CORS Policy & SSE Origin Headers
7. **File Path & Line Numbers:** `hire_grid_backend/src/config/cors.js:52-76`, `hire_grid_backend/src/services/realtime.service.js:53`
8. **Observed Evidence:** `cors.js:52-69` permits any `http://localhost:*` or `http://127.0.0.1:*` origin in production, allows `"*"` alongside `credentials: true`, and reflects arbitrary `access-control-request-headers`. `realtime.service.js:53` hardcodes `"Access-Control-Allow-Origin": "*"`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `cors.js:44-78` and `realtime.service.js:48-55`.
10. **Expected vs. Actual Behavior:** Expected: Production CORS restricts origins to verified domains and fixed headers. Actual: Localhost bypasses, wildcard+credentials, dynamic header reflection, and SSE `*` weaken origin isolation.
11. **Impact:** Expanded cross-origin attack surface on authenticated API and SSE routes.
12. **Root Cause:** Development conveniences left active unconditionally and manual SSE header override.
13. **Recommended Fix:** Restrict `localhost`/`127.0.0.1` origins to `env.NODE_ENV !== "production"`, define a static `allowedHeaders` list, disallow `"*"` when `credentials: true`, and validate SSE origin against allowlist.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** Production CORS rejects `http://localhost:*` and unknown origins; SSE sets explicit allowed origin rather than `*`.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-15`)

### `SEC-016`
1. **ID:** `SEC-016`
2. **Category:** `SEC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Real-Time SSE Stream Auth & Connection Limits (`/api/realtime/stream`)
7. **File Path & Line Numbers:** `hire_grid/src/lib/realtime.js:21-24`, `HireGridX/lib/core/network/realtime_service.dart:90`, `hire_grid_backend/src/routes/api.routes.js:24,158`, `hire_grid_backend/src/middlewares/auth.middleware.js:14-19`, `hire_grid_backend/src/services/realtime.service.js:24-75`
8. **Observed Evidence:** Both `realtime.js:21` and `realtime_service.dart:90` append `?token=<jwt>` to the SSE URL, while `api.routes.js:24` runs header-only `authenticate` before `/realtime/stream` (causing Web `EventSource` to fail `401` continuously). `realtime.service.js` also imposes no per-user or global cap on `connectedClients`.
9. **Reproduction Steps / Static Inspection Path:** Trace `realtime.js:21-24` -> `api.routes.js:24,158` -> `auth.middleware.js:14-19` -> `realtime.service.js:24-75`.
10. **Expected vs. Actual Behavior:** Expected: SSE authenticates cleanly without leaking long-lived JWTs in URLs, and connections are bounded per user/globally. Actual: Web SSE fails `401` in an infinite reconnect loop, mobile exposes JWT in URL query strings, and `connectedClients` is unbounded.
11. **Impact:** Live sync broken on web, bearer tokens leaked into access logs/history, and SSE connection exhaustion risk.
12. **Root Cause:** Native `EventSource` header limitation unhandled by `authenticate` and absence of short-lived SSE ticket exchange or connection limits.
13. **Recommended Fix:** Issue short-lived single-use SSE tickets (`POST /api/realtime/ticket`) for Web `EventSource` (or use `fetch`-based SSE with `Authorization`), remove `?token=` from `realtime_service.dart`, and cap `connectedClients` per user and globally.
14. **Estimated Effort:** `M` (3 hours)
15. **Dependencies:** Coordinate Web + Mobile SSE clients with backend ticket endpoint.
16. **Acceptance Criteria:** Web SSE connects (`200`) and receives `handshake` without long-lived JWTs in URLs; per-user SSE sockets are bounded.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-16`); `06-backend-and-api-quality.md` (`BE-M4-02`, `BE-M4-04`)

### `SEC-017`
1. **ID:** `SEC-017`
2. **Category:** `SEC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Web Frontend Hosting Headers (`hire_grid/vercel.json`)
7. **File Path & Line Numbers:** `hire_grid/vercel.json:1-37`
8. **Observed Evidence:** `vercel.json` defines only SPA `rewrites` and `Cache-Control` headers, with zero security headers.
9. **Reproduction Steps / Static Inspection Path:** Inspect `hire_grid/vercel.json:1-37`.
10. **Expected vs. Actual Behavior:** Expected: Vercel edge responses emit HSTS, CSP (`frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`. Actual: None configured.
11. **Impact:** Missing browser clickjacking, MIME-sniffing, and CSP hardening on the React origin.
12. **Root Cause:** Security headers omitted from `vercel.json`.
13. **Recommended Fix:** Add global `source: "/(.*)"` security headers in `hire_grid/vercel.json`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** Vercel responses include HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and strict CSP.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-17`)

### `SEC-018`
1. **ID:** `SEC-018`
2. **Category:** `SEC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Web Session Storage, JWT Expiry & Logout Revocation
7. **File Path & Line Numbers:** `hire_grid/src/lib/api.js:163,214`, `hire_grid/src/lib/authGuard.js:12`, `hire_grid_backend/src/config/env.js:13`, `hire_grid_backend/src/modules/auth/auth.service.js:13-20`, `hire_grid_backend/src/middlewares/auth.middleware.js:27`
8. **Observed Evidence:** Web stores 7-day JWTs (`env.js:13`) in `localStorage`. Backend provides no `/auth/logout` revocation, no `token_version` check, and `jwt.verify` omits explicit `algorithms: ["HS256"]`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `api.js:163`, `authGuard.js:12`, `env.js:13`, `auth.service.js:13-20`, `auth.middleware.js:27`.
10. **Expected vs. Actual Behavior:** Expected: Short-lived access tokens with revocable refresh sessions (`HttpOnly` cookie on web) and explicit `HS256` algorithm pinning. Actual: 7-day tokens readable via JS in `localStorage` with no server revocation.
11. **Impact:** Prolonged session compromise window upon token theft or post-logout/role-change reuse.
12. **Root Cause:** Stateless long-lived bearer JWT persisted in `localStorage`.
13. **Recommended Fix:** Adopt short-lived access tokens + `HttpOnly; Secure; SameSite=Lax` refresh cookies on web (revocable refresh tokens on mobile), pin `algorithms: ["HS256"]`, and enforce `token_version` + `POST /api/auth/logout`.
14. **Estimated Effort:** `L` (1 day)
15. **Dependencies:** Coordinate Web + Mobile auth client updates.
16. **Acceptance Criteria:** Logout or role/password change invalidates prior tokens; `jwt.verify` pins `algorithms: ["HS256"]`.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-18`)

### `SEC-019`
1. **ID:** `SEC-019`
2. **Category:** `SEC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** AI/Storage Rate Limiting & Error Information Disclosure
7. **File Path & Line Numbers:** `hire_grid_backend/src/routes/api.routes.js:37`, `hire_grid_backend/src/modules/storage/storage.routes.js:44`, `hire_grid_backend/src/config/env.js:5`, `hire_grid_backend/src/middlewares/error.middleware.js:18`, `users.controller.js:9`, `admin-users.controller.js:9`, `gate.controller.js:9`, `misc.controller.js:9`
8. **Observed Evidence:** `/parse-mcq` and `/storage/*` lack `sensitiveActionRateLimiter`; `env.js:5` defaults `NODE_ENV` to `"development"` (triggering `stack` traces in `error.middleware.js:18` when unset); 8 controllers manually return `res.status(500).json({ error: err.message })` bypassing centralized sanitization.
9. **Reproduction Steps / Static Inspection Path:** Inspect `api.routes.js:37`, `storage.routes.js:44`, `env.js:5`, `error.middleware.js:18`, and controller catch blocks.
10. **Expected vs. Actual Behavior:** Expected: Strict rate limits on expensive AI/storage endpoints, centralized sanitized 500 responses, and fail-safe `NODE_ENV`. Actual: Unthrottled Gemini/upload calls within global quota and raw SQL/stack error leakage.
11. **Impact:** Gemini billing/quota exhaustion and internal SQL/schema detail disclosure.
12. **Root Cause:** Missing `sensitiveActionRateLimiter` on costly routes and bypassed `errorHandler`.
13. **Recommended Fix:** Apply per-user/IP `sensitiveActionRateLimiter` to `/parse-mcq` and `/storage/*`; forward controller errors via `next(err)`; mask 500 details outside explicit local development.
14. **Estimated Effort:** `M` (2-3 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Rapid requests to `/parse-mcq` or `/storage/*` trigger `429`; production 500 responses never expose SQL errors or stack traces.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-19`); `06-backend-and-api-quality.md` (`BE-M4-02`, `ARCH-M4-03` error-disclosure part)

### `SEC-020`
1. **ID:** `SEC-020`
2. **Category:** `SEC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Supply-Chain Hygiene, Unused `@google/genai`, Committed `firebase-applet-config.json` & Unverified Advisory Audit
7. **File Path & Line Numbers:** `hire_grid/package.json:15-16`, `hire_grid/firebase-applet-config.json:1-10`, `.github/workflows/keep_alive.yml:16`, `hire_grid_backend/package-lock.json`, `hire_grid/package-lock.json`, `HireGridX/pubspec.lock`
8. **Observed Evidence:** `hire_grid/package.json:15` declares `@google/genai` (`^2.4.0`) with 0 imports in `hire_grid/src/`. `firebase-applet-config.json` commits static Firebase project/API key metadata even though `src/firebase.js` is a REST shim and `firebase` SDK is absent. Live `npm audit` / `flutter pub outdated` checks are `NOT VERIFIED` (`node_modules` absent, npm `403 Forbidden`, Flutter SDK absent).
9. **Reproduction Steps / Static Inspection Path:** Inspect `hire_grid/package.json:15`, `firebase-applet-config.json`, `keep_alive.yml:16`, and lockfiles.
10. **Expected vs. Actual Behavior:** Expected: Minimal pinned dependencies, no stale static cloud configs, and automated CVE checks. Actual: Unused `@google/genai`, stale Firebase config, and unverified transitive advisories.
11. **Impact:** Unnecessary client dependency footprint and unmonitored CVE exposure.
12. **Root Cause:** Leftover configs/deps from prior iterations and missing CI advisory checks.
13. **Recommended Fix:** Remove `@google/genai` from `hire_grid/package.json`, delete `firebase-applet-config.json` if unused, and run `npm audit --audit-level=high` + `flutter pub outdated` in CI.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** `OPS-003` (CI pipeline)
16. **Acceptance Criteria:** Unused client packages/configs removed; CI dependency audit runs cleanly with zero unmitigated High/Critical advisories.
17. **Source Report / Draft ID:** `18-security-audit.md` (`SEC-M5-20`); `01-architecture-and-inventory.md` (`ARCH-M2-04` config, `ARCH-M2-06` `@google/genai`); `08-performance-audit.md` (`PERF-M1-05` dependency)

---

## 3. Functional & User Journey Issues (`FUNC-001` – `FUNC-012`)

### `FUNC-001`
1. **ID:** `FUNC-001`
2. **Category:** `FUNC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Payment Proof Submission, History, Approval & Entitlement Granting (Backend, Web & Mobile)
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/plans/plans.service.js:258-291`, `hire_grid/src/components/admin/AdminPaymentRequestsTab.jsx:39-95`, `HireGridX/lib/data/network/http_repositories.dart:911-949`, `HireGridX/lib/features/plans/payment_method_screen.dart:41-190`, `HireGridX/lib/features/profile/subscriptions_history_screen.dart:46-75`
8. **Observed Evidence:** Backend `plansService.updatePaymentRequest` only executes `UPDATE payment_requests SET status = $1 WHERE id = $2` without granting plan/premium/company access or inserting into `purchases`. Web `AdminPaymentRequestsTab` compensates client-side by sending `fullPremiumExpiry` (dropped by `users.service.js`) and calls missing `DELETE /api/payment-requests/:id`. Mobile `submitPaymentProof` hardcodes `duration: '3 months'` (string -> PostgreSQL `INTEGER` 500 crash), `amount: 1499`, fake screenshot bool, and `PaymentMethodScreen` hardcodes `₹199` & `hiregridx@okhdfcbank`; `getPaymentHistory` calls admin-only `GET /api/payment-requests` (`403`), and `SubscriptionsHistoryScreen` hardcodes `"ACTIVE PLAN: Premium Access (3 Months)"`.
9. **Reproduction Steps / Static Inspection Path:** Trace `payment_method_screen.dart` -> `http_repositories.dart:911-949` -> `plans.service.js:258-291` -> `AdminPaymentRequestsTab.jsx:39-95`.
10. **Expected vs. Actual Behavior:** Expected: Students submit real selected plan payments + proofs, view their own payment history, and upon admin approval receive atomic plan/premium entitlement and a `purchases` row. Actual: Mobile payment submission crashes (`500`), mobile history returns `403`, backend approval grants zero entitlements, and web expiry is dropped.
11. **Impact:** Paid subscription monetization and access fulfillment are broken on Mobile and fragile/incomplete on Web.
12. **Root Cause:** Entitlement logic pushed into Web admin UI instead of a transactional backend handler; Mobile checkout hardcoded as prototype UI.
13. **Recommended Fix:** Make `PUT /api/payment-requests/:id` transactional on backend (deriving server plan pricing, granting `active_plan_id`/`has_full_premium`/`plan_expiry`/`granted_company_access`, inserting `purchases`, emitting SSE); add `GET /api/payment-requests/my` & `DELETE /api/payment-requests/:id`; wire Mobile `PaymentMethodScreen` & `SubscriptionsHistoryScreen` to `/plans/:id`, `/settings/payment`, integer `duration`, real image upload, and `currentUserProvider`.
14. **Estimated Effort:** `L` (1-2 days)
15. **Dependencies:** `DATA-001` (`payment_requests` schema columns), `DATA-002` (transactions)
16. **Acceptance Criteria:** Web & Mobile payment proof submissions succeed (`200`), students view own history, and admin approval atomically unlocks entitlements and records `purchases`.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-05`, `FUNC-M4-09`, `FUNC-M4-10`); `13-product-and-ux-completeness.md` (`PROD-M2-01`)

### `FUNC-002`
1. **ID:** `FUNC-002`
2. **Category:** `FUNC`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Exam Submission, Review Persistence, Spoiler Leakage, Master Sub-Tests & Mobile Mock Fallback
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/exam-attempts/exam-attempts.service.js:214,353-420,446-573,575-646`, `hire_grid_backend/src/modules/modules/modules.service.js:69-77`, `hire_grid/src/pages/student/StudentDashboard.jsx:1235-1280`, `HireGridX/lib/features/exam/exam_screen.dart:75-87,326-363`
8. **Observed Evidence:** (1) `submitExamAttempt` updates only `status = 'submitted', last_activity = $1` without saving `finalAnswers`, `score`, or `submitted_at`; `getExamAttemptReview` reads missing `submitted_at`/`score` and exposes `correctAnswers` even when `status === 'active'`. (2) `syncExamAttempt` merges client answers without stripping `_`-prefixed internal keys. (3) `getModuleQuestions` sets `includeCorrectAnswers = true` if `module_scores[id]` exists (retake spoiler). (4) Web `activeMasterModule` sub-tests start locally with `attemptId = null` -> `/attempts/null/submit` 404. (5) Mobile `ExamScreen` silently falls back to `MockData.sampleQuestions` on any `startExam` error and navigates to `ExamResultScreen` even when `_submitExam` fails.
9. **Reproduction Steps / Static Inspection Path:** Inspect `exam-attempts.service.js:214-646`, `modules.service.js:69-77`, `StudentDashboard.jsx:1235-1280`, `exam_screen.dart:75-87,326-363`.
10. **Expected vs. Actual Behavior:** Expected: Submitted answers/scores persist atomically, answers stay hidden during active/retake attempts, master sub-tests create valid attempts, and Mobile surfaces errors instead of fake mock exams. Actual: Reviews lose scores/answers, active/retake tests leak answers, sub-tests 404, and Mobile loads dummy sample questions on failure.
11. **Impact:** Compromises exam integrity, breaks post-exam review, causes silent data loss, and misleads mobile examinees.
12. **Root Cause:** Incomplete `exam_attempts` persistence, missing `status === 'submitted'` guard on review, local-only sub-test handling, and overly defensive `MockData` catch block.
13. **Recommended Fix:** Persist `finalAnswers`, `score`, `correct_count`, `xp_earned`, `submitted_at` on `exam_attempts`; strip `_`-prefixed keys in `/sync`; guard `/review` to `status === 'submitted'`; omit `correctAnswerIndex` during active/retake `GET /modules/:id/questions`; route master sub-tests through `/attempts/start`; replace Mobile `MockData` catch fallback with explicit error + retry UI.
14. **Estimated Effort:** `L` (1-2 days)
15. **Dependencies:** `DATA-001` (`exam_attempts` columns), `DATA-002` (`FOR UPDATE` row lock)
16. **Acceptance Criteria:** Submitted exams retain full answers/scores in `/review`; active/retake attempts leak zero answer keys; master sub-tests submit cleanly; Mobile renders error state on 403/404.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-07`, `FUNC-M4-11`, `FUNC-M4-12`); `06-backend-and-api-quality.md` (`BE-M4-04`); `05-frontend-code-quality.md` (`FE-M3-07`)

### `FUNC-003`
1. **ID:** `FUNC-003`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Web Login 2FA OTP Routes, Dead Web Forgot Password & Incomplete Mobile Password Reset / OTP Screen
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentAuth.jsx:160,195,256,579-583`, `hire_grid_backend/src/modules/auth/auth.routes.js:18-22`, `hire_grid_backend/routes/authRoutes.js:12-13`, `HireGridX/lib/features/auth/forgot_password_screen.dart:24-39,117`, `HireGridX/lib/features/auth/otp_verify_screen.dart:25-33`, `HireGridX/lib/data/network/http_repositories.dart:129-140`
8. **Observed Evidence:** Web `StudentAuth` calls `/auth/login/verify-otp` and `/auth/login/resend-otp` (present only in legacy `routes/authRoutes.js`, absent in `src/modules/auth/auth.routes.js`) and renders a non-clickable `<span>Forgot Password?</span>`. Mobile `ForgotPasswordScreen` calls `/auth/send-otp` and tells users a "password reset link" was emailed with no reset screen/endpoint; `OtpVerifyScreen` pre-fills `'141099'` and is unregistered in `app_router.dart`.
9. **Reproduction Steps / Static Inspection Path:** Compare `StudentAuth.jsx:160-283,579-583`, `auth.routes.js:1-24`, `forgot_password_screen.dart:24-125`, `otp_verify_screen.dart:25-33`.
10. **Expected vs. Actual Behavior:** Expected: Working OTP-backed password reset across Web and Mobile, clean OTP route alignment, and no unrouted pre-filled OTP screen. Actual: Web login OTP 404s, Web Forgot Password is dead, Mobile Forgot Password has no reset step, and `OtpVerifyScreen` is orphaned with `'141099'`.
11. **Impact:** Students cannot recover forgotten passwords on either platform.
12. **Root Cause:** Auth endpoints and OTP/reset UIs diverged during modular backend refactor.
13. **Recommended Fix:** Implement `POST /api/auth/forgot-password` and `POST /api/auth/reset-password` (OTP + new password); wire Web & Mobile Forgot Password UIs; align or remove dead `/auth/login/*` OTP branches; route or remove `OtpVerifyScreen` and clear `'141099'`.
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** `SEC-014`
16. **Acceptance Criteria:** Students complete password reset end-to-end via OTP on both Web and Mobile; zero 404 OTP calls or pre-filled OTP codes remain.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-02`, `FUNC-M4-03`); `01-architecture-and-inventory.md` (`ARCH-M2-03`); `02-ui-ux-visual-audit.md` (`UX-M3-03`); `13-product-and-ux-completeness.md` (`PROD-M2-04`)

### `FUNC-004`
1. **ID:** `FUNC-004`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Student Branch Persistence, Access-Control Default Mismatch & `0 Qs` Count
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentAuth.jsx:233-240`, `HireGridX/lib/features/onboarding/branch_selection_screen.dart:41-56`, `HireGridX/lib/data/network/http_repositories.dart:317-360`, `hire_grid/src/lib/accessControl.js:45,209`, `hire_grid_backend/src/services/accessChecker.service.js:319`, `hire_grid/src/components/student/StudentCompaniesView.jsx:264`
8. **Observed Evidence:** Web signup sends `branch` string without `branchId` (`users.branch_id = NULL`). Mobile `BranchSelectionScreen._onContinue()` updates `selectedBranchIdProvider` in memory without calling `PUT /api/users/:id`, and `HttpModuleRepository.getBranches()` reads `/hierarchy-nodes` instead of `/branches/active`. Frontend `accessControl.js:45` locks `accessType: "free"` companies while `StudentCompaniesView:115` badges them `"Free"` (contradicting backend default-allow), and `StudentCompaniesView:264` displays `mod.questions?.length || 0` (`0 Qs`) instead of `mod.questionCount`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `StudentAuth.jsx:233-240`, `branch_selection_screen.dart:41-56`, `http_repositories.dart:317-360`, `accessControl.js:45`, `StudentCompaniesView.jsx:264`.
10. **Expected vs. Actual Behavior:** Expected: Branch ID persists on signup/onboarding, free companies open without paywall contradiction, and module cards show real question counts. Actual: Mobile branch selection is lost on restart, free companies show `"Free"` yet lock, and modules show `0 Qs`.
11. **Impact:** Incorrect branch filtering on mobile, contradictory lock states on free companies, and misleading `0 Qs` module badges.
12. **Root Cause:** Unpersisted onboarding state, unaligned DTO contracts, and divergent client/server access-control defaults.
13. **Recommended Fix:** Persist `branchId` via `PUT /api/users/:id` in Mobile `BranchSelectionScreen` and at signup; query `/branches/active` for academic branches; align `accessControl.js` and `accessChecker.service.js` for `accessType === "free"` companies; display `mod.questionCount ?? mod.questions?.length ?? 0`.
14. **Estimated Effort:** `M` (4 hours)
15. **Dependencies:** `UX-003`
16. **Acceptance Criteria:** Branch selection persists in `users.branch_id` across restarts; free companies open smoothly; module cards display accurate question counts.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-04`, `FUNC-M4-05`, `FUNC-M4-06`, `FUNC-M4-07`, `FUNC-M4-10`); `13-product-and-ux-completeness.md` (`PROD-M2-02`)

### `FUNC-005`
1. **ID:** `FUNC-005`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Access Request End-to-End Workflow (Student & Admin)
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentDashboard.jsx:409-428`, `hire_grid_backend/src/database/init.js:169-174`, `hire_grid_backend/src/modules/misc/misc.service.js:158-167`, `hire_grid/src/components/admin/AdminAccessRequestsTab.jsx:27-57`, `hire_grid/src/pages/admin/AdminDashboard.jsx`
8. **Observed Evidence:** Student submits `{ userId, userName, userEmail, itemId, itemType, itemName }` to `POST /api/access-requests`, but `access_requests` table only has `(id, user_id, status, created_at)` so item metadata is dropped. `AdminAccessRequestsTab` is unmounted in `AdminDashboard.jsx`, updates via `setDoc(..., { merge: true })` (triggering 404 GET + duplicate-key POST), and crashes on `request.itemType.charAt(0)`.
9. **Reproduction Steps / Static Inspection Path:** Trace `StudentDashboard.jsx:409-428` -> `misc.service.js:158-167` -> `AdminAccessRequestsTab.jsx:27-57` -> `AdminDashboard.jsx`.
10. **Expected vs. Actual Behavior:** Expected: Students request access to `access_request_only` items and admins approve/reject via console. Actual: Item metadata is lost, admin tab is unreachable, and approval crashes.
11. **Impact:** `"Request Access"` feature is completely non-functional end-to-end.
12. **Root Cause:** Incomplete migration of `access_requests` from Firestore shim to PostgreSQL and omitted sidebar link.
13. **Recommended Fix:** Add `user_name`, `user_email`, `item_id`, `item_type`, `item_name` columns to `access_requests`; derive `userId` from `req.user.id`; add transactional `PUT /api/access-requests/:id`; mount `AdminAccessRequestsTab` in `AdminDashboard.jsx` sidebar.
14. **Estimated Effort:** `M` (4 hours)
15. **Dependencies:** `DATA-001`, `UX-002`
16. **Acceptance Criteria:** Student access requests retain item details, appear in Admin Console, and approval grants requested access atomically.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-06`, `FUNC-M4-08`)

### `FUNC-006`
1. **ID:** `FUNC-006`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Placement Missions (Mobile Empty State, Wrong Exam Route, Heartbeat URL, Grant Leak & Dead Web CTA)
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/placement-missions/placement-mission.service.js:23-105,226,500-544`, `HireGridX/lib/data/network/http_repositories.dart:795-820`, `HireGridX/lib/features/missions/mission_detail_screen.dart:262`, `hire_grid/src/components/student/PlacementMissionView.jsx:162-172`, `hire_grid/src/pages/student/StudentDashboard.jsx:204`
8. **Observed Evidence:** Backend `getMissions` omits `platform` from `cycle: { id, name }`, causing Mobile (`cyclePlatform == 'app' || 'both'`) to always show `"No Active Missions"`. Mobile `MissionDetailScreen` navigates to `/exam/att_mis_${exam.id}`, hitting `/attempts/start` instead of `/placement-mission/attempts/start`; Web `StudentDashboard.jsx:204` 30s heartbeat hardcodes `/attempts/${attemptId}/sync` even when `isPlacementAttempt` is true. Backend `createMissionCM`/`updateMissionCM` ignore `platform`, `getMissions` leaks ungranted modules, `submitMissionAttempt` blocks non-premium granted users, and Web `"Upgrade to Premium Membership"` queries non-existent `[label="Premium Plans"]`.
9. **Reproduction Steps / Static Inspection Path:** Trace `placement-mission.service.js:23-105,226,500-544` alongside `http_repositories.dart:795-820`, `mission_detail_screen.dart:262`, `PlacementMissionView.jsx:162-172`, `StudentDashboard.jsx:204`.
10. **Expected vs. Actual Behavior:** Expected: Active mobile missions display and launch via `/placement-mission/attempts/*`, CM `platform` saves, grants are consistent, and Web Upgrade button opens Plans. Actual: Mobile shows empty missions and 404s on launch, Web heartbeat 404s, and Web Upgrade button is dead.
11. **Impact:** Placement Missions are broken on Mobile and suffer broken upgrade/sync behavior on Web.
12. **Root Cause:** Serializer/route contract mismatch, hardcoded heartbeat URL, and stale DOM selector.
13. **Recommended Fix:** Include `platform` in `getMissions()`/`getLeaderboard()` and persist it in CM endpoints; align `getMissions` and `submitMissionAttempt` grant logic; route `mis_` prefixes to `/placement-mission/attempts/*` in Mobile `HttpExamRepository`; branch Web 30s sync URL on `isPlacementAttempt`; pass `onNavigateToPlans` prop to `PlacementMissionView`.
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Mobile renders active app/both missions and completes mission attempts end-to-end; Web heartbeat syncs `/placement-mission/attempts/:id/sync`; Upgrade button navigates to Plans.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-08`, `FUNC-M4-13`); `02-ui-ux-visual-audit.md` (`UX-M3-04`); `05-frontend-code-quality.md` (`FE-M3-02` heartbeat part)

### `FUNC-007`
1. **ID:** `FUNC-007`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Spaced-Repetition Revision Flow (Mobile Submit 404, Scheduler `'notified'` Exclusion & Missing Web UI)
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/revision/revision.controller.js:285-315,433-528`, `hire_grid_backend/controllers/revisionController.js:480-540`, `hire_grid_backend/src/services/scheduler.service.js:85`, `HireGridX/lib/features/revision/revision_screen.dart:414`, `HireGridX/lib/data/network/http_repositories.dart:510,1150-1197`
8. **Observed Evidence:** Mobile `RevisionScreen` navigates to `/exam/rev_$targetId`, starting via `/revisions/start/$topicId` (which creates no `exam_attempts` row) and submitting via `POST /attempts/$attemptId/submit` -> `404`. `scheduler.service.js` invokes legacy `processDueRevisions` which marks due schedules `'notified'`, whereas active `getUserRevisionSchedules` excludes `'notified'` (checking only `'pending'|'due'`), making notified revisions disappear from `todayDue`. Web student dashboard has no revision UI (`Daily Revision` button routes to `"general"`).
9. **Reproduction Steps / Static Inspection Path:** Trace `revision_screen.dart:414` -> `http_repositories.dart:510,1150` -> `revision.controller.js:285-528` -> `scheduler.service.js:85`.
10. **Expected vs. Actual Behavior:** Expected: Spaced-repetition tests submit cleanly, notified schedules stay visible in `todayDue`, and both Web and Mobile support revision practice. Actual: Mobile revision tests 404 on submit, notified schedules vanish, and Web lacks student revision UI.
11. **Impact:** Spaced-repetition retention loop is broken on Mobile and absent on Web.
12. **Root Cause:** Incomplete migration from legacy `controllers/revisionController.js` to `src/modules/revision/` and client/server endpoint mismatch.
13. **Recommended Fix:** Consolidate `processDueRevisions` into `src/modules/revision/`, include `'notified'` in `todayDue`, route `rev_` submissions to `/revisions/submit` (matching `SEC-009` server grading), and add a Web student Revision view.
14. **Estimated Effort:** `L` (1 day)
15. **Dependencies:** `SEC-009`, `ARCH-001`
16. **Acceptance Criteria:** Completing a revision test on Mobile/Web updates Day 1/3/7 schedules accurately and notified revisions stay in `todayDue`.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-09`, `FUNC-M4-14`); `06-backend-and-api-quality.md` (`BE-M4-05`)

### `FUNC-008`
1. **ID:** `FUNC-008`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Web Multi-Device Lockout & Device Request Labeling
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentDashboard.jsx:337-349`, `hire_grid_backend/src/modules/auth/auth.repository.js:132`, `hire_grid/src/components/admin/AdminOverviewTab.jsx:572`
8. **Observed Evidence:** `StudentDashboard.jsx:341` triggers `setDeviceBlocked(true)` whenever `currentUserDoc.deviceId !== currentDeviceId`. Because `auth.repository.js:132` overwrites scalar `users.device_id` on every new login, granting `max_devices = 2` still locks out Device #1 once Device #2 signs in, ignoring `allowed_devices`. `AdminOverviewTab.jsx:572` also mislabels `device_requests.device_id` as `"Current Device"`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `StudentDashboard.jsx:337-349`, `auth.repository.js:132`, `AdminOverviewTab.jsx:572`.
10. **Expected vs. Actual Behavior:** Expected: Multi-device students (`max_devices > 1`) stay signed in on all devices in `allowed_devices`. Actual: Device #1 is locked out as soon as Device #2 logs in.
11. **Impact:** Approved multi-device access breaks legitimate students on Web.
12. **Root Cause:** Client checks scalar `deviceId` instead of `allowedDevices` array.
13. **Recommended Fix:** Update `StudentDashboard.jsx` to check whether `currentDeviceId` is in `currentUserDoc.allowedDevices` (falling back to `deviceId` only if array is empty) and fix `"Requested Device"` label in `AdminOverviewTab.jsx`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** `SEC-007`
16. **Acceptance Criteria:** A student with `max_devices = 2` remains logged in across both approved browsers simultaneously.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-03` web part, `FUNC-M4-04`)

### `FUNC-009`
1. **ID:** `FUNC-009`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Staff Account Update SQL Syntax & Revision Pool-Size Query
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/admin-users/admin-users.repository.js:88-96`, `hire_grid/src/components/admin/AdminRevisionModulesTab.jsx:183-189`, `hire_grid/src/lib/api.js:143`
8. **Observed Evidence:** `admin-users.repository.js:89,93` omits `$` before `${paramIndex++}` (`password = ${paramIndex++}` and `allowed_platforms = ${paramIndex++}`), generating invalid PostgreSQL SQL when updating staff passwords or `allowedPlatforms`. Separately, `AdminRevisionModulesTab.jsx:183` passes `{ params: { topicId, moduleIds } }` to `api.get()`, which ignores `requestOptions.params` and drops query parameters.
9. **Reproduction Steps / Static Inspection Path:** Inspect `admin-users.repository.js:88-96`, `AdminRevisionModulesTab.jsx:183-189`, and `api.js:143-185`.
10. **Expected vs. Actual Behavior:** Expected: Staff password/`allowedPlatforms` updates execute valid `$N` SQL, and revision pool-size preview sends `?topicId=...&moduleIds=...`. Actual: Staff updates throw PostgreSQL syntax errors, and pool-size preview omits all filter params.
11. **Impact:** Admins cannot rotate staff passwords or edit staff platform permissions; revision module builders get inaccurate pool counts.
12. **Root Cause:** Missing `$` typo in template literal SQL builder and Axios-style `{ params }` passed to `fetch` wrapper.
13. **Recommended Fix:** Add `$` (`password = $${paramIndex++}`, `allowed_platforms = $${paramIndex++}`) in `admin-users.repository.js`, and serialize `params` via `URLSearchParams` in `AdminRevisionModulesTab.jsx` / `api.js`.
14. **Estimated Effort:** `S` (30 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** Updating staff password and `allowedPlatforms` succeeds (`200`); `/admin/revision-modules/pool-size` receives serialized query params.
17. **Source Report / Draft ID:** `06-backend-and-api-quality.md` (`BE-M4-03` SQL typo); `04-functional-and-user-journeys.md` (`FUNC-M4-17`); `05-frontend-code-quality.md` (`FE-M3-04`)

### `FUNC-010`
1. **ID:** `FUNC-010`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Exam Anti-Cheat `keyup` Listener Leak & `useDataFetch` Abort Cleanup
7. **File Path & Line Numbers:** `hire_grid/src/hooks/useExamAntiCheat.js:213,222-233,341-367`, `hire_grid/src/hooks/useWatermark.js:12-17`, `hire_grid/src/hooks/useDataFetch.js:44-50`
8. **Observed Evidence:** `useExamAntiCheat` registers an anonymous inline `keyup` listener (`341-346`) that `removeEventListener` (`352-366`) never removes; `useWatermark.triggerWatermarkVisibility` (`12`) is recreated every render and placed in `registerViolation` dependencies (`222-233`), leaking a permanent `window` `keyup` listener on every render/question change. Both hooks leave `setTimeout`s uncleaned. In `useDataFetch.js:44-50`, `const cleanup = fetchData()` returns a `Promise` (async function), so `typeof cleanup === "function"` is always `false` and `AbortController` never aborts on unmount.
9. **Reproduction Steps / Static Inspection Path:** Inspect `useExamAntiCheat.js:213-367`, `useWatermark.js:12-17`, `useDataFetch.js:15-50`.
10. **Expected vs. Actual Behavior:** Expected: Event listeners, timers, and in-flight requests clean up cleanly on unmount/re-run. Actual: Permanent `keyup` listeners accumulate across renders and post-exam; unmounted fetches never abort.
11. **Impact:** Memory leaks, duplicate PrintScreen violation triggers, and stale post-unmount state updates.
12. **Root Cause:** Inline anonymous listener, un-memoized hook function in dependencies, and async return treated as synchronous cleanup.
13. **Recommended Fix:** Extract named `handleKeyup` and remove it in cleanup; memoize `triggerWatermarkVisibility` with `useCallback`; clear all timeouts on unmount; create `AbortController` directly in `useEffect` in `useDataFetch.js`.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** `keyup` listener is cleanly removed on teardown; `useDataFetch` aborts requests on unmount; zero leaked timers.
17. **Source Report / Draft ID:** `05-frontend-code-quality.md` (`FE-M3-01`, `FE-M3-02` AbortController part)

### `FUNC-011`
1. **ID:** `FUNC-011`
2. **Category:** `FUNC`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Web Client Cache Invalidation & Session Isolation (`firebase.js`, `api.js`, `useApiData.js`)
7. **File Path & Line Numbers:** `hire_grid/src/firebase.js:126-174`, `hire_grid/src/lib/api.js:7`, `hire_grid/src/hooks/useApiData.js:4`, `hire_grid/src/lib/realtime.js:42-60`
8. **Observed Evidence:** `firebase.js` stores `localStorage` keys as `cache_${userId}:${url}`, while `invalidateCache(collectionName)` checks `queryKey.startsWith(\`/\${collectionName}\`)` without stripping `${userId}:`—so `localStorage` entries never invalidate on writes (lasting up to 60m). `api.js` `responseCache` and `useApiData.js` `cacheMap` are global Maps not scoped by user ID, and `realtime.js` SSE updates invalidate `api.js` only—leaving `firebase.js` and `useApiData.js` caches stale.
9. **Reproduction Steps / Static Inspection Path:** Compare `firebase.js:132` with `154-160`, and inspect `api.js:7`, `useApiData.js:4`, `realtime.js:42-60`.
10. **Expected vs. Actual Behavior:** Expected: Mutations and SSE sync events invalidate all client caches immediately, and caches partition/clear cleanly on logout. Actual: Stale data persists across reloads and fast account switching risks reading prior user's cached payloads.
11. **Impact:** Admins/students observe stale catalogs/statuses after edits, and shared browsers risk stale user cache hits.
12. **Root Cause:** Prefix mismatch in `invalidateCache` and three disconnected un-scoped client cache stores.
13. **Recommended Fix:** Fix `invalidateCache` prefix matching for `${userId}:`, scope `responseCache`/`cacheMap` by `userId`, wire `realtime.js` to invalidate all active cache stores, and purge all caches on logout.
14. **Estimated Effort:** `M` (2-3 hours)
15. **Dependencies:** Coordinate with `PERF-006`.
16. **Acceptance Criteria:** Mutations and SSE sync events immediately evict stale entries across `api.js`, `firebase.js`, and `useApiData.js`; logout clears all cached data.
17. **Source Report / Draft ID:** `05-frontend-code-quality.md` (`FE-M3-03`); `08-performance-audit.md` (`PERF-M1-06` cache-sync part)

### `FUNC-012`
1. **ID:** `FUNC-012`
2. **Category:** `FUNC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Student Profile Education/Streak Persistence & Mobile Feedback Category
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/users/users.service.js:52`, `hire_grid/src/pages/student/StudentDashboard.jsx:1049,1121`, `HireGridX/lib/data/network/http_repositories.dart:1070-1086`, `hire_grid_backend/src/modules/misc/misc.service.js`
8. **Observed Evidence:** `users.service.js:52` `allowedStudentKeys` strips `collegeName`, `universityName`, `graduationYear`, `streak`, and `lastExamAttemptDate` on student profile/exam updates. Mobile `submitFeedback` sends `category`, whereas backend expects `feedbackType`, saving `feedback_type = NULL`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `users.service.js:52`, `StudentDashboard.jsx:1049,1121`, `http_repositories.dart:1070-1086`.
10. **Expected vs. Actual Behavior:** Expected: Student profile education fields and streaks persist in DB, and mobile feedback saves `feedback_type`. Actual: Education/streak updates silently drop, and mobile feedback loses its category.
11. **Impact:** Students lose edited college/graduation details and study streaks; admin feedback filtering misses mobile categories.
12. **Root Cause:** Whitelist/column omission in `users` and field-name mismatch (`category` vs `feedbackType`).
13. **Recommended Fix:** Add corresponding DB columns (`DATA-001`) and allow safe profile fields in `users.service.js` (keeping `streak` server-computed on exam submit), and accept `feedbackType || category` in `misc.service.js`.
14. **Estimated Effort:** `M` (2 hours)
15. **Dependencies:** `DATA-001`
16. **Acceptance Criteria:** Student education edits and server-computed streaks persist; mobile feedback persists non-null `feedback_type`.
17. **Source Report / Draft ID:** `04-functional-and-user-journeys.md` (`FUNC-M4-10`, `FUNC-M4-15`)

---

## 4. Database & Data Integrity Issues (`DATA-001` – `DATA-006`)

### `DATA-001`
1. **ID:** `DATA-001`
2. **Category:** `DATA`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Schema/Code Column Mismatches, Scheduler `DATE` Crash & Orphan Question Inserts
7. **File Path & Line Numbers:** `hire_grid_backend/src/database/init.js:8-39,132-174,262,306-317,354,518`, `hire_grid_backend/src/services/scheduler.service.js:18-48`, `hire_grid_backend/src/modules/modules/modules.repository.js:127,149-165`
8. **Observed Evidence:** (1) `leaderboard_job_runs.run_date` is `DATE`, while `scheduler.service.js` inserts `"YYYY-MM-DD_AM"` / `"_PM"`, failing every scheduled leaderboard run. (2) `saveModules` inserts `modules` with `m.id || crypto.randomUUID()`, then inserts `questions` with `m.id` (`undefined` -> `NULL`), creating orphan questions with `module_id = NULL`. (3) Missing columns read/written by clients/services: `exam_attempts(score, submitted_at)`, `access_requests(user_name, user_email, item_id, item_type, item_name)`, `payment_requests(payment_method, payment_proof_url)`, `users(college_name, university_name, graduation_year, streak, last_exam_attempt_date)`. (4) `first_attempts` has duplicate `CREATE TABLE` statements at `init.js:262,354`.
9. **Reproduction Steps / Static Inspection Path:** Compare `init.js` DDL against `scheduler.service.js:18-48`, `modules.repository.js:127-165`, `exam-attempts.service.js:619`, `AdminAccessRequestsTab.jsx`, `AdminPaymentRequestsTab.jsx`.
10. **Expected vs. Actual Behavior:** Expected: Every column and type referenced by backend/clients exists in PostgreSQL, and newly created modules link their questions via generated UUIDs. Actual: Daily leaderboard cron fails every run, new modules without preset IDs orphan questions, and core features lose fields.
11. **Impact:** Silent cron failure, orphaned question data, and broken reviews/access-requests/payments/profiles.
12. **Root Cause:** Schema DDL lagged behind feature changes and `modules.repository.js` failed to reuse the generated `moduleId`.
13. **Recommended Fix:** Create transactional migration `v13` adding missing columns and converting `leaderboard_job_runs.run_date` to `VARCHAR(32)` (or `(run_date DATE, period VARCHAR(4))`), assign `const moduleId = m.id || crypto.randomUUID()` before inserting questions, and remove duplicate `first_attempts` DDL.
14. **Estimated Effort:** `L` (1 day)
15. **Dependencies:** `DATA-003`
16. **Acceptance Criteria:** `runLeaderboardJob` succeeds cleanly; creating a module without preset `id` attaches all questions; all service/UI columns exist in schema.
17. **Source Report / Draft ID:** `07-database-and-data-integrity.md` (`DATA-M4-02`); `06-backend-and-api-quality.md` (`BE-M4-06` scheduler SQL)

### `DATA-002`
1. **ID:** `DATA-002`
2. **Category:** `DATA`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Pool-Level Transaction Bug, Missing Row Locks & Unreleased DB Clients
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/modules/modules.repository.js:81,187,191`, `hire_grid_backend/src/modules/plans/plans.service.js:149,212,224`, `hire_grid_backend/src/modules/branches/branches.service.js:161-164,243-246,307-310,396-399`, `hire_grid_backend/src/modules/exam-attempts/exam-attempts.service.js:235`, `hire_grid_backend/src/modules/placement-missions/placement-mission.service.js:228,353-355`, `hire_grid_backend/src/modules/users/users.repository.js:126-163`
8. **Observed Evidence:** `saveModules` and `savePlan` execute `pool.query("BEGIN")`/`"COMMIT"`/`"ROLLBACK"` directly on `pool` instead of a checked-out `client`. `branches.service.js` omits `finally { client.release(); }`, leaking clients if `ROLLBACK` throws. `submitExamAttempt` and `submitMissionAttempt` lack `SELECT ... FOR UPDATE` row locks (allowing double-XP on concurrent submits) and race `recalculateLeaderboardSnapshots`. `updateDeviceRequestStatus` updates `device_requests` and `users` without a transaction or lock.
9. **Reproduction Steps / Static Inspection Path:** Inspect transaction/lock patterns in all 6 listed files.
10. **Expected vs. Actual Behavior:** Expected: All multi-statement mutations run on a single `pool.connect()` client with `finally { client.release() }`, and attempt submissions lock rows via `FOR UPDATE`. Actual: Pool-level transactions break atomicity, failed rollbacks leak connections, and concurrent submits double-award XP/race leaderboards.
11. **Impact:** Data corruption, pool exhaustion, double-XP exploits, and corrupted leaderboard snapshots under concurrent traffic.
12. **Root Cause:** Direct `pool.query` transaction calls and omitted pessimistic locking.
13. **Recommended Fix:** Refactor `saveModules`, `savePlan`, and `updateDeviceRequestStatus` to `const client = await pool.connect()` with `try/catch/finally { client.release() }`; enforce `finally` release in `branches.service.js`; add `SELECT ... FOR UPDATE` on `exam_attempts` / `placement_mission_attempts` and advisory locks around leaderboard recalculation.
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Zero `pool.query("BEGIN"|"COMMIT"|"ROLLBACK")` calls remain; concurrent `/submit` calls award XP once and serialize leaderboard updates.
17. **Source Report / Draft ID:** `07-database-and-data-integrity.md` (`DATA-M4-02` tx part); `06-backend-and-api-quality.md` (`BE-M4-04` lock part, `BE-M4-07`)

### `DATA-003`
1. **ID:** `DATA-003`
2. **Category:** `DATA`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Non-Transactional Inline Migrations, Silent Boot Failure & DDL Drift (`init.js` vs `migrations/*.sql`)
7. **File Path & Line Numbers:** `hire_grid_backend/src/database/init.js:526-915`, `hire_grid_backend/src/server.js:13`, `hire_grid_backend/migrations/migration_v8_platform_control.sql`, `hire_grid_backend/migrations/migration_v9_platform_control.sql`, `hire_grid_backend/migrations/rollback_v9_platform_control.sql`
8. **Observed Evidence:** Inline migrations `v2`–`v12` run without `BEGIN`/`COMMIT` and catch/log errors without rethrowing, letting `server.js` start on broken schemas. `v10_allowed_platforms` runs before `v9_platform_control`; `init.js` omits `CHECK (platform IN ('web','app','both'))` present in `migrations/*.sql`; and `v9` in `init.js:840` alters `users.max_devices DEFAULT 999` (contradicting `DEFAULT 1` and `migration_v9_platform_control.sql`). `rollback_v9` overwrites all rows to `'both'`.
9. **Reproduction Steps / Static Inspection Path:** Compare `init.js:526-915` against `migrations/*.sql` and `server.js:13`.
10. **Expected vs. Actual Behavior:** Expected: Transactional, ordered, fail-fast migrations with identical constraints/defaults across `init.js` and SQL files. Actual: Partial silent migration failures, out-of-order execution, and schema/default drift across environments.
11. **Impact:** Silent boot on inconsistent DB schemas and unintended `max_devices = 999` default on migrated databases.
12. **Root Cause:** Dual imperative/SQL migration setup without transactional runner or fail-fast startup gate.
13. **Recommended Fix:** Run each migration inside a `client` `BEGIN`/`COMMIT` transaction, rethrow fatal DDL errors so startup aborts, unify `init.js` and `migrations/*.sql` (including `CHECK` constraints and intended `max_devices` default), and move away from boot-time DDL in production.
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Failed migrations roll back cleanly and abort boot; fresh DB and migrated DB produce identical `CHECK` constraints and defaults.
17. **Source Report / Draft ID:** `07-database-and-data-integrity.md` (`DATA-M4-01`); `12-devops-deployment-and-ops.md` (`OPS-M2-04` drift part)

### `DATA-004`
1. **ID:** `DATA-004`
2. **Category:** `DATA`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Missing Foreign Keys, Orphan Records & Branch-Deletion Silent Exposure
7. **File Path & Line Numbers:** `hire_grid_backend/src/database/init.js:8-317,624-662`, `hire_grid_backend/src/utils/queryBuilder.js:90-137`
8. **Observed Evidence:** 15+ core tables (`exam_attempts`, `first_attempts`, `purchases`, `payment_requests`, `access_requests`, `device_requests`, `feedbacks`, `user_revision_schedules`, `user_revision_attempts`, `notifications`, `security_logs`, `login_otps`, `hierarchy_nodes.parent_id`, `modules.parent_id`, `content_branch_mappings.content_id`, `exam_questions.exam_id`) define no foreign keys. When a branch is deleted (`ON DELETE CASCADE`), restricted companies/modules lose all mapping rows, and `queryBuilder.js` (`OR NOT EXISTS (...)`) immediately exposes them to **all** branches.
9. **Reproduction Steps / Static Inspection Path:** Inspect `init.js` table schemas and `queryBuilder.js:90-137`.
10. **Expected vs. Actual Behavior:** Expected: Referential integrity enforced via FKs/cascade cleanup, and deleted branch mappings fail closed (never turning restricted content global). Actual: Parent deletes create widespread orphan records and silently expose branch-restricted items globally.
11. **Impact:** Orphaned data accumulation and silent cross-branch content exposure after branch deletion.
12. **Root Cause:** Foreign keys omitted and `NOT EXISTS` branch fallback treats unmapped content as `ALL`.
13. **Recommended Fix:** Clean existing orphans and add FKs (`ON DELETE CASCADE`/`SET NULL`) via migration; delete polymorphic `content_branch_mappings` on `deleteModule`/`deleteHierarchyNode`; track explicit `'ALL'` vs `'NONE'` scope rather than inferring global visibility from zero rows.
14. **Estimated Effort:** `L` (1 day)
15. **Dependencies:** `DATA-003`
16. **Acceptance Criteria:** Deleting users, companies, modules, or branches leaves zero orphan records and never leaks restricted items to other branches.
17. **Source Report / Draft ID:** `07-database-and-data-integrity.md` (`DATA-M4-03`)

### `DATA-005`
1. **ID:** `DATA-005`
2. **Category:** `DATA`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** `plan_mappings.branch_id` Foreign Key Domain Collision
7. **File Path & Line Numbers:** `hire_grid_backend/src/database/init.js:376`, `hire_grid_backend/src/modules/plans/plans.service.js:200`
8. **Observed Evidence:** `plan_mappings.branch_id` (`init.js:376`) references `hierarchy_nodes(id)` (`general_branch`), whereas `users.branch_id` (`init.js:658`) and `company_branch_mappings` reference `branches(id)`. `savePlan` (`plans.service.js:200`) validates `branchId` against `hierarchy_nodes`.
9. **Reproduction Steps / Static Inspection Path:** Compare `init.js:376,658` and `plans.service.js:200`.
10. **Expected vs. Actual Behavior:** Expected: Clear domain separation between academic `branches` and learning `hierarchy_nodes` (or explicit `node_id` column name). Actual: `plan_mappings.branch_id` points to `hierarchy_nodes`, inviting confusion with `branches.id`.
11. **Impact:** Plan-to-branch mapping bugs when developers/admins pass academic `branches.id` values.
12. **Root Cause:** Reused column name `branch_id` across two distinct tables (`branches` vs `hierarchy_nodes`).
13. **Recommended Fix:** Rename or add explicit `hierarchy_node_id` alongside documentation/validation in `plans.service.js` and `AdminPlansTab.jsx`.
14. **Estimated Effort:** `M` (2-3 hours)
15. **Dependencies:** `DATA-003`
16. **Acceptance Criteria:** Plan mappings reference unambiguously named node/branch columns without FK confusion.
17. **Source Report / Draft ID:** `07-database-and-data-integrity.md` (`DATA-M4-04` §3.2)

### `DATA-006`
1. **ID:** `DATA-006`
2. **Category:** `DATA`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Missing Composite Indexes on Request, OTP, Notification & Attempt Tables
7. **File Path & Line Numbers:** `hire_grid_backend/src/database/init.js:132-270,691`, `hire_grid_backend/src/modules/misc/misc.service.js:53`
8. **Observed Evidence:** Hot filter/sort columns lack composite indexes: `payment_requests(user_id, status, created_at DESC)`, `device_requests(user_id, status, created_at DESC)`, `access_requests(user_id, status, created_at DESC)`, `otps(email)`, `login_otps(email, used_at, created_at)`, `user_revision_attempts(user_id, attempted_at DESC)`, `notifications(user_id, is_read, created_at DESC)`, `first_attempts(module_id)`, and `content_branch_mappings(content_id, content_type, assignment_scope, branch_id)`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `CREATE INDEX` statements in `init.js` against query predicates in `misc.service.js`, `plans.service.js`, `otp.service.js`, `revision.controller.js`, `queryBuilder.js`.
10. **Expected vs. Actual Behavior:** Expected: Composite indexes cover common filtering and sorting columns. Actual: Sequential scans on request queues, OTP verification, notifications, and stats aggregations.
11. **Impact:** Degraded query latency and Neon compute overhead as rows grow.
12. **Root Cause:** Indexes omitted when adding status/user/date filter queries.
13. **Recommended Fix:** Add `CREATE INDEX CONCURRENTLY IF NOT EXISTS` (or standard indexed migration in `v13`) for all listed composite keys.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** `DATA-003`
16. **Acceptance Criteria:** Migration creates all missing composite indexes cleanly without breaking writes.
17. **Source Report / Draft ID:** `07-database-and-data-integrity.md` (`DATA-M4-05`, `PERF-M4-04`); `08-performance-audit.md` (`PERF-M1-02` index part)

---

## 5. Architecture & Code Structure Issues (`ARCH-001` – `ARCH-006`)

### `ARCH-001`
1. **ID:** `ARCH-001`
2. **Category:** `ARCH`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Dual Coexisting Backend Trees (`src/` vs Legacy Root Folders) & Duplicate `pg.Pool`
7. **File Path & Line Numbers:** `hire_grid_backend/src/services/scheduler.service.js:85-86`, `hire_grid_backend/controllers/revisionController.js:1`, `hire_grid_backend/config/db.js:5-26`, legacy root `controllers/`, `routes/`, `middlewares/`, `services/`, `utils/`
8. **Observed Evidence:** `src/services/scheduler.service.js:85` imports `../../controllers/revisionController`, which loads legacy `../config/db.js` and creates a **second independent `pg.Pool`** lacking Neon `-pooler` rewriting. Meanwhile legacy `controllers/`, `routes/`, `middlewares/`, `services/`, `utils/` coexist alongside `src/` with diverging logic (e.g., `/auth/login/verify-otp` only in legacy `routes/authRoutes.js`).
9. **Reproduction Steps / Static Inspection Path:** Inspect `scheduler.service.js:85` -> `controllers/revisionController.js:1` -> `config/db.js:5-26`.
10. **Expected vs. Actual Behavior:** Expected: Single modular `src/` codebase sharing one pooled DB connection and consistent domain logic. Actual: Two active `pg.Pool` instances and split-brain legacy controllers.
11. **Impact:** Doubles Neon DB connection footprint, causes split-brain revision behavior, and invites developers to edit dead legacy files.
12. **Root Cause:** Incomplete migration from flat Express directory structure into `src/modules/*`.
13. **Recommended Fix:** Port `processDueRevisions` into `src/modules/revision/`, point `scheduler.service.js` to it, verify zero imports target legacy folders, and remove legacy root `config/`, `controllers/`, `middlewares/`, `routes/`, `services/`, `utils/`.
14. **Estimated Effort:** `M` (4 hours)
15. **Dependencies:** `FUNC-007`
16. **Acceptance Criteria:** Only one `pg.Pool` initializes at runtime; zero files in `src/` import legacy root directories.
17. **Source Report / Draft ID:** `01-architecture-and-inventory.md` (`ARCH-M2-01`); `06-backend-and-api-quality.md` (`BE-M4-01`, `ARCH-M4-01`)

### `ARCH-002`
1. **ID:** `ARCH-002`
2. **Category:** `ARCH`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Unsafe DB Retry Heuristic, Broken Timeout Exclusions & `ERR_HTTP_HEADERS_SENT` Races
7. **File Path & Line Numbers:** `hire_grid_backend/src/database/connection.js:46,56`, `hire_grid_backend/src/middlewares/timeout.middleware.js:11-28`
8. **Observed Evidence:** `connection.js:56` retries any DB error matching `msg.includes("read")`, including non-transient errors and mutating queries. `timeout.middleware.js:11` checks `req.path.startsWith("/storage/upload")` (failing to match mounted `/api/storage/local-upload`), fails to exclude `/api/realtime/stream` SSE or `/api/parse-mcq`, and does not abort in-flight controllers when sending `504` (causing `ERR_HTTP_HEADERS_SENT`).
9. **Reproduction Steps / Static Inspection Path:** Inspect `connection.js:46-95` and `timeout.middleware.js:11-28`.
10. **Expected vs. Actual Behavior:** Expected: Retries apply only to idempotent reads on true connection errors; timeouts exclude uploads/SSE and guard `res.headersSent`. Actual: Arbitrary `"read"` errors trigger mutating retries, and slow requests race `504` with late `res.json()`.
11. **Impact:** Duplicate mutation risk on transient failures, broken timeout exclusions, and unhandled header-already-sent errors.
12. **Root Cause:** Overly broad string match in `isDbConnectionError`, path prefix mismatch in root middleware, and missing cancellation/header guards.
13. **Recommended Fix:** Remove `msg.includes("read")` and restrict retries to safe `SELECT`/idempotent queries on `ECONNRESET`/`ETIMEDOUT`/`57P0*`; exclude `/api/storage/` and `/api/realtime/stream` (and adjust `/api/parse-mcq`) in `timeout.middleware.js` with `res.headersSent` guards on controller responses.
14. **Estimated Effort:** `M` (3 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Non-idempotent mutations never retry on `"read"` errors; SSE/uploads are excluded cleanly; timed-out handlers never throw `ERR_HTTP_HEADERS_SENT`.
17. **Source Report / Draft ID:** `06-backend-and-api-quality.md` (`BE-M4-06`, `BE-M4-09`, `PERF-M4-02`)

### `ARCH-003`
1. **ID:** `ARCH-003`
2. **Category:** `ARCH`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Dead Repository Methods, Unused Utilities, Stub Routes & No-Op Client Audit Logger
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/placement-missions/placement-mission.repository.js:105-190`, `hire_grid_backend/src/utils/ApiResponse.js`, `hire_grid_backend/src/utils/asyncHandler.js`, `hire_grid_backend/src/routes/api.routes.js:146-148`, `hire_grid_backend/src/modules/misc/misc.controller.js:100-140`, `hire_grid/src/auditLogger.js:1-4`, `hire_grid/src/hooks/useFullScreenSecurity.js:1-100`, `HireGridX/lib/data/repositories/app_repositories.dart:112-114`
8. **Observed Evidence:** `placement-mission.repository.js:105-190` contains 4 dead SQL methods targeting non-existent columns while `placement-mission.service.js` runs inline SQL. `ApiResponse` and `asyncHandler` are unused by controllers; `miscController` swallows DB errors returning `200 []`; `api.routes.js:146-148` exposes no-op `/admin/revision-questions` stubs; `auditLogger.js`, `useFullScreenSecurity.js`, and mobile `StorageRepository` are unimplemented stubs.
9. **Reproduction Steps / Static Inspection Path:** Inspect listed files and cross-reference callers across both apps.
10. **Expected vs. Actual Behavior:** Expected: Consistent `asyncHandler` -> `errorHandler` pipeline, clean repositories without dead SQL, real error status codes on read failures, and no dead stub routes/files. Actual: Divergent response envelopes, silent 200 on DB outages, and dead stubs cluttering the codebase.
11. **Impact:** Masks DB read failures from monitoring, increases maintenance friction, and leaves unguarded stub endpoints exposed.
12. **Root Cause:** Incremental refactors left unused abstractions and stub files behind.
13. **Recommended Fix:** Adopt `asyncHandler` + `ApiResponse` consistently across controllers, propagate DB read errors to `errorHandler`, delete dead methods in `placement-mission.repository.js` and `/admin/revision-questions` stubs (or implement properly), and wire/remove `auditLogger.js`, `useFullScreenSecurity.js`, and `StorageRepository`.
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** Coordinate with `SEC-019`
16. **Acceptance Criteria:** Zero controllers swallow DB errors as `200 []`; dead stub routes/methods/files removed or wired.
17. **Source Report / Draft ID:** `01-architecture-and-inventory.md` (`ARCH-M2-07`); `06-backend-and-api-quality.md` (`BE-M4-02`, `ARCH-M4-02`, `ARCH-M4-03`)

### `ARCH-004`
1. **ID:** `ARCH-004`
2. **Category:** `ARCH`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Frontend Monolith Components, Inline `TreeNode` & Legacy `firebase.js` Shim
7. **File Path & Line Numbers:** `hire_grid/src/components/admin/AdminModulesTab.jsx:1-2677`, `hire_grid/src/pages/student/StudentDashboard.jsx:1-2418`, `hire_grid/src/components/admin/AdminPlacementMissionTab.jsx:1-1378`, `hire_grid/src/components/admin/AdminBranchesTab.jsx:582`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:1-1207`, `hire_grid/src/components/admin/AdminUsersTab.jsx:1-1073`, `hire_grid/src/firebase.js:1-400`
8. **Observed Evidence:** Six React components exceed 1,000–2,677 lines; `AdminBranchesTab.jsx:582` declares `function TreeNode` inside the parent render function (causing full subtree unmount/remount on every parent state update); `src/firebase.js` emulates Firestore (`doc`, `collection`, `onSnapshot`, `writeBatch`) over REST + polling.
9. **Reproduction Steps / Static Inspection Path:** Inspect line counts and `AdminBranchesTab.jsx:582` component declaration.
10. **Expected vs. Actual Behavior:** Expected: Modular domain components (<400 lines), module-level memoized `TreeNode`, and direct REST client/hooks instead of Firestore shim. Actual: Multi-thousand-line monoliths, remounting tree nodes, and Firestore compatibility indirection.
11. **Impact:** High regression risk, lost tree expand/collapse state on re-render, and poor code maintainability/testability.
12. **Root Cause:** Features layered directly onto giant page files and legacy Firebase-to-REST adapter.
13. **Recommended Fix:** Move `TreeNode` to module scope immediately; decompose `StudentDashboard`, `AdminModulesTab`, `AdminPlacementMissionTab`, `ContentManagerDashboard`, and `AdminUsersTab` into focused feature components/hooks; progressively replace `firebase.js` calls with `api.js` hooks.
14. **Estimated Effort:** `XL` (3-5 days)
15. **Dependencies:** `QA-001` (add tests before refactoring)
16. **Acceptance Criteria:** `TreeNode` declared outside parent component; monoliths split into focused modules with clean boundaries.
17. **Source Report / Draft ID:** `05-frontend-code-quality.md` (`FE-M3-05`); `01-architecture-and-inventory.md` (`ARCH-M2-04`)

### `ARCH-005`
1. **ID:** `ARCH-005`
2. **Category:** `ARCH`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Unmounted Google OAuth Client UI & Unused Mobile Packages
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/auth/auth.routes.js:14`, `hire_grid/src/` (0 matches for `/auth/google`), `HireGridX/pubspec.yaml:16-33`
8. **Observed Evidence:** Backend implements `POST /api/auth/google`, yet neither Web nor Mobile mounts a Google Sign-In UI flow. Meanwhile `HireGridX/pubspec.yaml` includes 5 unused packages (`fl_chart`, `percent_indicator`, `connectivity_plus`, `package_info_plus`, `lucide_icons`) with zero imports across `HireGridX/lib/`.
9. **Reproduction Steps / Static Inspection Path:** Search `hire_grid/src/` for `/auth/google` and `HireGridX/lib/` for listed `pubspec.yaml` dependencies.
10. **Expected vs. Actual Behavior:** Expected: Only used dependencies are shipped, and planned auth endpoints are either wired in clients or disabled until ready. Actual: Dead backend OAuth endpoint (without UI) and 5 unused mobile packages.
11. **Impact:** Unnecessary mobile dependency bloat and unexercised auth route surface (`SEC-006`).
12. **Root Cause:** Partial feature scaffolding and unpruned starter dependencies.
13. **Recommended Fix:** Prune unused packages from `HireGridX/pubspec.yaml`; either mount Google Sign-In cleanly on Web/Mobile (after fixing `SEC-006`) or feature-flag/disable `/api/auth/google`.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** `SEC-006`
16. **Acceptance Criteria:** Zero unused packages in `pubspec.yaml`; Google OAuth status is aligned across backend and clients.
17. **Source Report / Draft ID:** `01-architecture-and-inventory.md` (`ARCH-M2-05`, `ARCH-M2-06` unused deps)

### `ARCH-006`
1. **ID:** `ARCH-006`
2. **Category:** `ARCH`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Web 401 Hard Redirects, Base64url JWT Decode, Dead `BOOTING` Branch & Hardcoded Mobile Platform Header
7. **File Path & Line Numbers:** `hire_grid/src/lib/api.js:235`, `hire_grid/src/lib/authGuard.js:20`, `hire_grid/src/App.jsx:57,140`, `HireGridX/lib/core/network/dio_client.dart:30,115`, `HireGridX/lib/providers/app_providers.dart:151,213`
8. **Observed Evidence:** `api.js:235` forces `window.location.href = "/"` on `401` (or `/users/` `404`), discarding `/admin` context and causing hard reloads. `authGuard.js:20` calls `atob(parts[1])` without converting base64url `-`/`_` characters. `App.jsx:140` retains a dead `BOOTING` branch. `dio_client.dart:30` hardcodes `'X-Client-Platform': 'android'` on all mobile OS targets, and `app_providers.dart` mutates `StateProvider` via `Future.microtask` inside `FutureProvider`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `api.js:235`, `authGuard.js:20`, `App.jsx:140`, `dio_client.dart:30`, `app_providers.dart:151,213`.
10. **Expected vs. Actual Behavior:** Expected: Base64url-safe JWT decoding, role-aware SPA router redirect on 401, accurate runtime OS header, and pure Riverpod providers. Actual: Potential decode errors on `-`/`_` JWTs, jarring full-page redirects to `/`, and hardcoded `'android'` header on iOS/Web.
11. **Impact:** Edge-case client auth failures, poor admin session-expiry UX, and inaccurate telemetry headers.
12. **Root Cause:** Quick utility helpers missing edge-case normalization and side-effect isolation.
13. **Recommended Fix:** Normalize `-`/`_` + padding before `atob` in `authGuard.js`; emit an auth-expired event handled by React Router preserving `/admin` vs `/`; delete dead `BOOTING` branch; detect actual OS via `Platform` / `kIsWeb` in `dio_client.dart`; migrate `forceRefresh` providers to `AsyncNotifier`.
14. **Estimated Effort:** `M` (2-3 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Base64url tokens decode reliably; 401 redirects smoothly via Router to role-appropriate login; `X-Client-Platform` reflects actual platform.
17. **Source Report / Draft ID:** `05-frontend-code-quality.md` (`FE-M3-08`)

---

## 6. Performance Issues (`PERF-001` – `PERF-007`)

### `PERF-001`
1. **ID:** `PERF-001`
2. **Category:** `PERF`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Unbounded `memoryCache` (OOM Risk) & Unsynchronized Backend Caches
7. **File Path & Line Numbers:** `hire_grid_backend/src/middlewares/cache.middleware.js:11-57`, `hire_grid_backend/src/services/cache.service.js:10-21`, `hire_grid_backend/src/modules/branches/branches.service.js:84,152,234`, `hire_grid_backend/src/routes/api.routes.js:110-115`
8. **Observed Evidence:** `cache.middleware.js:11` declares `const memoryCache = new Map()` with zero `maxEntries` limit and zero periodic sweep (unlike `CacheService`, capped at 500). Furthermore, `branches.service.js` clears `cacheService` rather than `cache.middleware.js` (`clearCache`), and `PUT /companies/:companyId/branches` / `PUT /content-mappings/*` have no route-cache invalidation, leaving `/companies`, `/modules`, and `/hierarchy-nodes` stale for 30s after admin edits.
9. **Reproduction Steps / Static Inspection Path:** Inspect `cache.middleware.js:11-57`, `cache.service.js:10-21`, `branches.service.js:84-234`, `api.routes.js:110-115`.
10. **Expected vs. Actual Behavior:** Expected: Single bounded LRU/TTL cache invalidated consistently whenever branch/content mappings change. Actual: Unbounded `Map` memory growth under query variance and stale cached responses after mapping updates.
11. **Impact:** OOM crash risk on Render free tier and stale visibility after admin updates.
12. **Root Cause:** Independent middleware `Map` built separately from `CacheService` without mutual invalidation hooks.
13. **Recommended Fix:** Back `cache.middleware.js` with `CacheService` (bounded LRU <= 500 entries + periodic sweep) and invalidate route caches whenever branch/company/content mappings mutate.
14. **Estimated Effort:** `M` (2-3 hours)
15. **Dependencies:** `SEC-004`
16. **Acceptance Criteria:** `memoryCache` enforces hard entry limit + TTL sweep; mapping updates immediately evict affected `/companies`, `/modules`, and `/hierarchy-nodes` cache keys.
17. **Source Report / Draft ID:** `08-performance-audit.md` (`PERF-M1-01` OOM part); `06-backend-and-api-quality.md` (`BE-M4-05` sync part, `BE-M4-08`)

### `PERF-002`
1. **ID:** `PERF-002`
2. **Category:** `PERF`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Full-Table `questions` Scan, Per-Row Recursive CTEs & N+1 Sequential Loops
7. **File Path & Line Numbers:** `hire_grid_backend/src/modules/modules/modules.repository.js:57-61`, `hire_grid_backend/src/modules/placement-missions/placement-mission.repository.js:56-60`, `hire_grid_backend/src/utils/platformHelper.js:53-95`, `hire_grid_backend/src/modules/news/news.service.js:196-205`, `hire_grid_backend/src/modules/placement-missions/placement-mission.service.js:23-39`, `hire_grid_backend/src/services/accessChecker.service.js:304-316`
8. **Observed Evidence:** `modules.repository.js:57-61` and `placement-mission.repository.js:56-60` join a full-table `SELECT module_id, COUNT(*) FROM questions GROUP BY module_id`. `platformHelper.js:53-95` embeds per-row correlated `WITH RECURSIVE anc AS (...)` subqueries. `news.service.js:196-205` executes 1 `INSERT INTO notifications` per student in a `for` loop (`O(N)` queries); `placement-mission.service.js:23-39` and `accessChecker.service.js:304-316` execute sequential access/ancestor queries inside loops.
9. **Reproduction Steps / Static Inspection Path:** Inspect SQL joins/loops in the 6 referenced files.
10. **Expected vs. Actual Behavior:** Expected: Set-based bulk notification inserts, filtered/cached question counts, and single-pass ancestor/access lookups. Actual: `O(N)` sequential queries on news publish, full `questions` scans, and per-row recursive CTEs.
11. **Impact:** >18s `504` timeouts when publishing news at scale and severe latency degradation on Neon PostgreSQL.
12. **Root Cause:** Iterative DB calls inside `for` loops and unindexed/uncached dynamic joins.
13. **Recommended Fix:** Replace `_notifyStudents` loop with `INSERT INTO notifications (...) SELECT ... FROM users ...`; batch-resolve mission access and ancestor attributes; cache/maintain `question_count` on `modules` (or filter by candidate module IDs) and precompute effective ancestor platform flags.
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** `DATA-006`
16. **Acceptance Criteria:** News publish runs 1 bulk `INSERT`; `EXPLAIN ANALYZE` avoids full `questions` sequential scans and per-row recursive CTEs.
17. **Source Report / Draft ID:** `08-performance-audit.md` (`PERF-M1-02`); `07-database-and-data-integrity.md` (`PERF-M4-03`, `DATA-M4-04` N+1 part)

### `PERF-003`
1. **ID:** `PERF-003`
2. **Category:** `PERF`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Eager `mermaid`/`katex`/`recharts` Bundle Loading & Greedy `manualChunks` (`hire_grid`)
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentDashboard.jsx:42,59`, `hire_grid/src/components/common/SvgDiagram.jsx:2`, `hire_grid/src/components/common/MathText.jsx:2-5`, `hire_grid/vite.config.js:22-37`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:33-41`, `hire_grid/src/components/admin/AdminOverviewTab.jsx:30-37`
8. **Observed Evidence:** `StudentDashboard.jsx` eagerly imports `SvgDiagram`, `MathText`, and all 7 student sub-views; `SvgDiagram` and `MathText` statically import `mermaid`, `react-markdown`, `remark-math`, and `rehype-katex`. `ContentManagerDashboard` and `AdminOverviewTab` statically import `recharts`. `vite.config.js:22` evaluates `id.includes('react')` first, pulling `react-markdown` and other `react-*` packages into `vendor-react`.
9. **Reproduction Steps / Static Inspection Path:** Inspect top-level imports in listed files and `vite.config.js:22-37`.
10. **Expected vs. Actual Behavior:** Expected: Heavy diagram/math/chart engines load lazily when rendering quizzes/charts, with `vendor-react` isolated cleanly. Actual: Diagram/math bundles load upfront on `/student-dashboard` and `vendor-react` absorbs unrelated `react-*` libs.
11. **Impact:** Bloated initial JS payload and slower Time-to-Interactive on mobile/low-end browsers.
12. **Root Cause:** Static top-level imports in shared components and overly broad `id.includes('react')` chunk matcher.
13. **Recommended Fix:** Dynamically `import("mermaid")` inside `useEffect`, lazy-load `MathText`/`SvgDiagram`, student sub-views, and `recharts` cards, and match exact package paths (`/node_modules/react/`, `/node_modules/react-dom/`, `/node_modules/react-router-dom/`) in `vite.config.js`.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** `hire_grid/node_modules` installed to verify `vite build` output
16. **Acceptance Criteria:** `vendor-react` contains only React core/router; `vendor-diagrams`/`vendor-katex` are deferred until a quiz/diagram renders.
17. **Source Report / Draft ID:** `08-performance-audit.md` (`PERF-M1-04`)

### `PERF-004`
1. **ID:** `PERF-004`
2. **Category:** `PERF`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Unpaginated List Endpoints, Full-Table `/api/stats` & Repeated `information_schema` Queries
7. **File Path & Line Numbers:** `hire_grid_backend/src/utils/queryBuilder.js:211-223`, `hire_grid_backend/src/modules/users/users.repository.js:7-19`, `hire_grid_backend/src/modules/misc/misc.service.js:50-67,134-137`, `hire_grid_backend/src/modules/companies/companies.service.js:88-94`
8. **Observed Evidence:** `queryBuilder.js:211-223` applies `LIMIT` only if `reqQuery.limit !== undefined`; `/users`, `/modules`, `/companies`, `/hierarchy-nodes`, `/payment-requests`, `/device-requests`, `/access-requests`, `/feedbacks`, `/news`, `/admin/revision-modules` return unbounded tables by default. `misc.service.js:50-67` aggregates all `users`, `modules`, and `first_attempts`. `companies.service.js:88-94` queries `information_schema.columns` on every `saveCompany` call.
9. **Reproduction Steps / Static Inspection Path:** Inspect `queryBuilder.js:211-223`, `users.repository.js:7-19`, `misc.service.js:50-67`, `companies.service.js:88-94`.
10. **Expected vs. Actual Behavior:** Expected: Bounded default pagination limits (`50–100`) and boot-cached schema metadata. Actual: Full-table JSON payloads when `limit` is omitted and extra metadata query per company write.
11. **Impact:** High memory/bandwidth usage and slower DB responses as tables grow.
12. **Root Cause:** Backward-compatible Firestore `getDocs` shim omits `limit`; column type check not memoized.
13. **Recommended Fix:** Enforce default/max `LIMIT` across list endpoints (updating admin UIs to paginate cleanly), memoize `companies.created_at` type at startup, and cache/summarize `/api/stats`.
14. **Estimated Effort:** `M` (4 hours)
15. **Dependencies:** Coordinate pagination UI in `DataTable` / `AdminUsersTab`.
16. **Acceptance Criteria:** List endpoints cap default page sizes cleanly; `saveCompany` issues zero `information_schema` queries.
17. **Source Report / Draft ID:** `08-performance-audit.md` (`PERF-M1-03`); `07-database-and-data-integrity.md` (`PERF-M4-04` pagination part)

### `PERF-005`
1. **ID:** `PERF-005`
2. **Category:** `PERF`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Oversized `459.29 KB` Public Auth Logo Asset Without Dimensions
7. **File Path & Line Numbers:** `hire_grid/public/dark_logo.png` (`470,312 bytes`), `hire_grid/src/components/auth/AuthBrand.jsx:98-101`, `hire_grid/src/components/auth/AuthLayout.jsx:19-23`
8. **Observed Evidence:** `public/dark_logo.png` weighs `470,312 bytes` (`459.29 KB`) and renders at `40px` height on unauthenticated `/` and `/admin` without explicit HTML `width`/`height` attributes or `fetchpriority="high"`.
9. **Reproduction Steps / Static Inspection Path:** Check file size of `public/dark_logo.png` and JSX `<img>` attributes in `AuthBrand.jsx` / `AuthLayout.jsx`.
10. **Expected vs. Actual Behavior:** Expected: Lightweight WebP/SVG logo (`< 25 KB`) with explicit `width`/`height` to avoid CLS. Actual: Nearly half-megabyte PNG fetched twice in DOM (`UI-008`) on first load.
11. **Impact:** Degraded LCP and wasted mobile bandwidth on public landing pages.
12. **Root Cause:** Uncompressed full-resolution raster PNG shipped in `public/`.
13. **Recommended Fix:** Convert `dark_logo.png` to an optimized WebP or SVG (`< 25 KB`) and add explicit `width`/`height` attributes.
14. **Estimated Effort:** `S` (30 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** Auth logo transfer size `< 25 KB` with explicit `width`/`height` attributes.
17. **Source Report / Draft ID:** `08-performance-audit.md` (`PERF-M1-05` logo part)

### `PERF-006`
1. **ID:** `PERF-006`
2. **Category:** `PERF`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Redundant 90s Polling, Sync `localStorage` Serialization, Uncapped SSE Reconnects & Exam `answers` Interval Churn
7. **File Path & Line Numbers:** `hire_grid/src/firebase.js:126-134,322-353`, `hire_grid/src/pages/student/StudentDashboard.jsx:208-224`, `hire_grid/src/lib/realtime.js:87`, `HireGridX/lib/core/network/realtime_service.dart:170`
8. **Observed Evidence:** `firebase.js:346` starts a `90s` `setInterval` per `onSnapshot` call (2–4 concurrent pollers per tab) and synchronously `JSON.stringify`s full collections into `localStorage`. `StudentDashboard.jsx:223` places `answers` in the 30s exam auto-sync `useEffect` dependency array, destroying/recreating `setInterval` on every answer click. Both `realtime.js:87` and `realtime_service.dart:170` retry disconnected SSE streams every 5s infinitely with zero backoff/cap.
9. **Reproduction Steps / Static Inspection Path:** Inspect `firebase.js:126-134,322-353`, `StudentDashboard.jsx:208-224`, `realtime.js:87`, `realtime_service.dart:170`.
10. **Expected vs. Actual Behavior:** Expected: Pause polling while SSE is active, avoid sync `localStorage` dumps of large lists, hold `answers` in a `useRef` for 30s sync, and use capped exponential backoff on SSE reconnects. Actual: Redundant polling, main-thread JSON serialization, interval churn per click, and infinite 5s reconnect storms.
11. **Impact:** Unnecessary API/battery load, UI jank on large datasets, and irregular exam sync intervals.
12. **Root Cause:** Overlapping Firestore polling shim + SSE transport, reactive dependency mistake, and fixed 5s reconnect timer.
13. **Recommended Fix:** Suppress 90s polling while SSE is connected; store `answers` in `useRef` for the 30s exam heartbeat; drop `localStorage` caching for large admin collections; add exponential backoff with jitter + max cap to SSE clients.
14. **Estimated Effort:** `M` (3 hours)
15. **Dependencies:** `SEC-016`, `FUNC-011`
16. **Acceptance Criteria:** Zero duplicate 90s polls when SSE is healthy; selecting MCQ options does not reset the 30s interval; SSE reconnects back off exponentially.
17. **Source Report / Draft ID:** `08-performance-audit.md` (`PERF-M1-06`); `05-frontend-code-quality.md` (`FE-M3-07` SSE reconnect part)

### `PERF-007`
1. **ID:** `PERF-007`
2. **Category:** `PERF`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Backend Pool Timeout Budget & Mobile Image/Font/Provider Optimization
7. **File Path & Line Numbers:** `hire_grid_backend/src/config/database.js:14-36,77-113`, `hire_grid_backend/src/middlewares/timeout.middleware.js:11-31`, `HireGridX/pubspec.yaml:13-33`, `HireGridX/assets/images/Application logo.png` (`172,163 B`), `HireGridX/assets/images/app_logo.png` (`172,163 B`), `HireGridX/lib/shared/widgets/brand_logo.dart:30-37`, `HireGridX/lib/features/home/presentation/dashboard_screen.dart:705,820`, `HireGridX/lib/features/news/presentation/news_screen.dart:83,168`, `HireGridX/lib/core/theme/text_styles.dart:8-63`, `HireGridX/lib/core/network/realtime_service.dart:45-79`
8. **Observed Evidence:** Backend `database.js:18-21` duplicates `keepAlive` keys in `connectionString` config (omitting them in `DB_HOST` branch) and sets `connectionTimeoutMillis: 20000` with 3 retries—exceeding `requestTimeout(18000)`. On Mobile, `pubspec.yaml` lacks `cached_network_image` (using raw `Image.network`), bundles two byte-identical `172,163 B` logo PNGs, fetches `GoogleFonts` dynamically without bundled `.ttf` assets, and `realtime_service.dart` invalidates 10 Riverpod providers simultaneously on any entity update.
9. **Reproduction Steps / Static Inspection Path:** Inspect `database.js`, `timeout.middleware.js`, `HireGridX/pubspec.yaml`, `assets/images/`, `brand_logo.dart`, `text_styles.dart`, `realtime_service.dart`.
10. **Expected vs. Actual Behavior:** Expected: Clean pool retries fitting inside HTTP timeout budget; cached decoded mobile images, single logo asset, bundled fonts, and entity-scoped Riverpod invalidation. Actual: Connect timeout > HTTP timeout, duplicate PNGs, uncached network images, runtime font fetches, and 10-provider rebuild cascades.
11. **Impact:** Unpredictable cold-start `504`s on backend; bloated APK, higher mobile data usage, and unnecessary mobile rebuilds.
12. **Root Cause:** Unaligned timeout budgets and unoptimized mobile asset/state wiring.
13. **Recommended Fix:** Deduplicate `keepAlive` across both `Pool` branches and lower `connectionTimeoutMillis` (`5000ms`); add `cached_network_image` with `memCacheWidth`/`Height`, remove duplicate `Application logo.png`, bundle Poppins/Inter `.ttf` files, and invalidate only matching providers by `event['entity']`.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** Flutter SDK to rebuild/test mobile changes
16. **Acceptance Criteria:** DB retries fit within 18s HTTP timeout; mobile bundles 1 logo asset, caches network images, uses local fonts, and scopes SSE invalidations.
17. **Source Report / Draft ID:** `08-performance-audit.md` (`PERF-M1-07`, `PERF-M1-08`)

---

## 7. UI & Visual Design Issues (`UI-001` – `UI-008`)

### `UI-001`
1. **ID:** `UI-001`
2. **Category:** `UI`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Web Global Tailwind CSS v4 `@theme` Color Scale Collapse (`hire_grid`)
7. **File Path & Line Numbers:** `hire_grid/src/index.css:110-148`
8. **Observed Evidence:** `@theme` maps `--color-emerald-500`, `emerald-600`, `teal-500`, `teal-600`, `blue-500`, `blue-600` all to `#14532D`; `slate-50` & `slate-100` to `#FAF7F0`; `slate-200` & `slate-300` to `#E7E1D5`; `slate-500` & `slate-600` to `#6B7280`; and `slate-900` & `slate-950` to `#111827`.
9. **Reproduction Steps / Static Inspection Path:** Read `hire_grid/src/index.css:110-148` and check contrast of `text-emerald-500`/`text-blue-600` inside `#111827` dark containers.
10. **Expected vs. Actual Behavior:** Expected: Distinct shade ramps for `emerald`, `teal`, `blue`, and `slate` preserving hierarchy and contrast in light and dark themes. Actual: Multiple standard shades collapse to identical hexes, yielding `#14532D` text on `#111827` (`1.84:1`) and flat nested containers.
11. **Impact:** Severe low-contrast text and broken visual hierarchy across Student, Admin, and Common views.
12. **Root Cause:** Brand palette hexes assigned directly to standard Tailwind shade tokens in `@theme`.
13. **Recommended Fix:** Move Forest Green/Cream tokens to dedicated semantic/brand tokens (`--color-brand-primary`, `--bg-surface`) and restore standard Tailwind `emerald`, `teal`, `blue`, and `slate` scales.
14. **Estimated Effort:** `M` (2-4 hours)
15. **Dependencies:** Coordinate with `UI-004`, `UI-005`, `A11Y-006`
16. **Acceptance Criteria:** Standard Tailwind shade scales restored; zero `1.84:1` `#14532D`-on-`#111827` dark-mode defects.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UI-M3-01`

### `UI-002`
1. **ID:** `UI-002`
2. **Category:** `UI`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Flutter Mobile (`HireGridX`) Light-Mode Gold / XP / Paid Badges (`1.10:1` Contrast)
7. **File Path & Line Numbers:** `HireGridX/lib/core/theme/app_colors.dart:9-56`, `HireGridX/lib/shared/widgets/stat_widgets.dart:166,227,540`, `HireGridX/lib/features/dashboard/dashboard_screen.dart:351`
8. **Observed Evidence:** `AppColors.sandBeige` is `#F1F5F9` and `AppColors.accentYellow` aliases `sandBeige` (`#F1F5F9`). `MedalRankPill` (Gold), `StatCardMini` (XP Earned), `YourProgressCard` (XP bar), `TierBadge` (`PAID`), and `DashboardScreen` (Active Mission icon) render `#F1F5F9` on `#FFFFFF` cards (`1.10:1` contrast).
9. **Reproduction Steps / Static Inspection Path:** Trace `AppColors.accentYellow` in `app_colors.dart:11,55` and its consumers in `stat_widgets.dart` and `dashboard_screen.dart`.
10. **Expected vs. Actual Behavior:** Expected: High-contrast amber/gold (`>=4.5:1` text, `>=3:1` icons) on light surfaces. Actual: Near-white `#F1F5F9` on `#FFFFFF` renders Gold/XP/Paid indicators virtually invisible.
11. **Impact:** Critical legibility failure on core gamification and paywall UI in `HireGridX` light mode.
12. **Root Cause:** Palette change updated `sandBeige` to `#F1F5F9` while keeping `accentYellow = sandBeige`.
13. **Recommended Fix:** Set `accentYellow` / `accentGold` to `#D97706` (light) / `#FBBF24` (dark) and align `AppColors` token names with actual palette values.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Gold medals, XP bars/icons, and `PAID` badges achieve `>=4.5:1` text and `>=3:1` icon contrast in light and dark modes.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UI-M3-05`

### `UI-003`
1. **ID:** `UI-003`
2. **Category:** `UI`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Flutter Mobile (`HireGridX`) Dark-Mode Exam & Payment Selection Tiles (`1.16:1` Contrast)
7. **File Path & Line Numbers:** `HireGridX/lib/shared/widgets/exam_widgets.dart:28-40,83`, `HireGridX/lib/shared/widgets/utility_widgets.dart:15-20,153-197`, `HireGridX/lib/shared/widgets/stat_widgets.dart:623`
8. **Observed Evidence:** `MCQOptionTile` (selected/correct) and `PaymentMethodTile` (selected) hardcode `bgColor = AppColors.paleMint` (`#DCFCE7`) while rendering text with `context.textPrimary` (`#F8FAFC` in dark mode = `1.16:1` contrast). `ShimmerCard` hardcodes light `AppColors.lightGrey` (`#E2E8F0`).
9. **Reproduction Steps / Static Inspection Path:** Inspect `exam_widgets.dart:28-40,83`, `utility_widgets.dart:15-20,153-197`, and `app_colors.dart:109` under dark brightness.
10. **Expected vs. Actual Behavior:** Expected: Selected tiles use dark green tint (`context.primaryGreenLight` `#142D29`) paired with `#F8FAFC` text. Actual: Light `#DCFCE7` background paired with `#F8FAFC` text renders selected answers unreadable.
11. **Impact:** Selected MCQ options during timed exams and selected payment methods become unreadable in Dark Mode.
12. **Root Cause:** Static light-mode `AppColors.paleMint`/`lightGrey` used instead of theme-aware `context.primaryGreenLight`/`tertiarySurface`.
13. **Recommended Fix:** Replace static `AppColors.paleMint` and `AppColors.lightGrey` with `context.primaryGreenLight` and `context.tertiarySurface`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** Selected exam/payment tiles and shimmer placeholders maintain `>=4.5:1` text contrast in both Light and Dark themes.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UI-M3-06`

### `UI-004`
1. **ID:** `UI-004`
2. **Category:** `UI`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** 17+ Undefined Tailwind Shade Classes Silently Dropping Styles
7. **File Path & Line Numbers:** `hire_grid/src/App.jsx:117`, `DataTable.jsx:96,175`, `ErrorBoundary.jsx:46,60`, `Skeletons.jsx:27`, `StudentDashboard.jsx:1084,1894,2145`, `StudentCompaniesView.jsx:69`, `StudentHierarchyView.jsx:219`, `StudentProfileView.jsx:106`, `StudentPlansView.jsx:52`, `PremiumPurchaseView.jsx:252`, `AdminUsersTab.jsx:620`, `AdminSettingsTab.jsx:87`, `AdminPaymentRequestsTab.jsx:264`, `AdminSystemHealthTab.jsx:202`, `AdminAuditLogTab.jsx:75`
8. **Observed Evidence:** Components reference 17+ non-existent Tailwind shades (`slate-850`, `slate-805`, `slate-750`, `slate-655`, `slate-650`, `slate-455`, `slate-450`, `slate-350`, `slate-255`, `slate-250`, `slate-205`, `slate-105`, `emerald-750`, `emerald-550`, `emerald-455`, `emerald-450`, `rose-550`) not defined in `index.css` `@theme`.
9. **Reproduction Steps / Static Inspection Path:** Search `hire_grid/src/` for `-(850|805|750|655|650|455|450|350|255|250|205|105|550)`.
10. **Expected vs. Actual Behavior:** Expected: Valid Tailwind CSS classes generating borders, muted text, and hover states. Actual: Tailwind v4 outputs zero CSS rules for undefined shades, silently dropping styling.
11. **Impact:** Missing card/input borders, missing hover backgrounds, and unstyled text across 15+ screens.
12. **Root Cause:** Mid-step shade suffixes authored without defining custom tokens.
13. **Recommended Fix:** Replace all undefined shades with semantic CSS variables (`border-[var(--border-default)]`) or standard Tailwind 50–950 steps.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** `UI-001`
16. **Acceptance Criteria:** Zero undefined Tailwind color utility classes remain in `hire_grid/src/`.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UI-M3-02`

### `UI-005`
1. **ID:** `UI-005`
2. **Category:** `UI`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Competing Dark Surface Palettes Across Student Subviews, Loaders & Skeletons
7. **File Path & Line Numbers:** `hire_grid/index.html:12`, `hire_grid/src/index.css:251-265`, `Skeletons.jsx:7-268`, `DashboardLoader.jsx:51`, `ProgressCircuitLoader.jsx:144`, `StudentCompaniesView.jsx:69`, `StudentHierarchyView.jsx:258`, `StudentProfileView.jsx:36`, `StudentPlansView.jsx:52`, `StudentDashboard.jsx:2350`, `PackagePreviewView.jsx:163-273`, `PlatformSelector.jsx:25-60`
8. **Observed Evidence:** `index.html` hardcodes `class="dark"` and `#070D19`; `.skeleton-shimmer` hardcodes `#0e1629`–`#17223b`; `Skeletons.jsx` hardcodes `bg-slate-900`/`bg-slate-950`; student subviews and onboarding modal use `#050B14`/`#0E1629` inside `.std-panel` (`#1F2937`), while `PackagePreviewView`/`PlatformSelector` introduce purple/indigo accents against the Forest Green brand.
9. **Reproduction Steps / Static Inspection Path:** Inspect `index.html:2-13`, `index.css:251-265`, `Skeletons.jsx:7`, and listed subviews.
10. **Expected vs. Actual Behavior:** Expected: Consistent light (`#FAF7F0`/`#FFFFFF`) and dark (`#111827`/`#1F2937`) theme tokens across boot, loaders, skeletons, modals, and subviews. Actual: Light-mode users see dark shimmer bars inside white tables, dark flashes on boot/load, and 3 mismatched dark navy shades.
11. **Impact:** Fragmented visual system and jarring light-mode flashes during loading/onboarding.
12. **Root Cause:** Partial migration from an older `#070D19` navy palette to Forest Green + Cream / Slate.
13. **Recommended Fix:** Convert `.skeleton-shimmer`, `Skeletons.jsx`, loaders, onboarding modal, and student subviews to `:root`/`.dark` CSS custom properties (`--bg-page`, `--bg-surface`, `--bg-elevated`).
14. **Estimated Effort:** `M` (4 hours)
15. **Dependencies:** `UI-001`
16. **Acceptance Criteria:** Light and dark modes render consistent surfaces across boot, loaders, skeletons, and all student/admin subviews.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UI-M3-03`

### `UI-006`
1. **ID:** `UI-006`
2. **Category:** `UI`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Operator Login Portal (`/admin`) Color Palette & `AdminNewsTab` Toast Shadowing
7. **File Path & Line Numbers:** `hire_grid/src/components/auth/auth.css:21,61,133,330,480`, `hire_grid/src/components/auth/SecurityIllustration.jsx:19-179`, `hire_grid/src/components/admin/AdminNewsTab.jsx:40,213`
8. **Observed Evidence:** `--auth-blue-light` is `#22C55E` (green) applied to `.auth-hero-line--blue`, `.auth-brand-badge--operator`, and `.auth-switch-link--operator`, clashing with `.auth-btn--operator` (`#2563EB`) and `SecurityIllustration.jsx` (`#2563EB`/`#60A5FA`); `.auth-nav` (`rgba(2,12,24,0.80)`) and `.auth-select option` (`#041426`) retain legacy navy colors. Separately, `AdminNewsTab.jsx:40` shadows global `showToast` with a disparate bottom-right toast container.
9. **Reproduction Steps / Static Inspection Path:** Compare `auth.css:21` vs `auth.css:480` and `SecurityIllustration.jsx:20`; inspect `AdminNewsTab.jsx:40,213`.
10. **Expected vs. Actual Behavior:** Expected: Unified operator login palette and consistent global toast placement. Actual: Green headings mixed with blue CTA/illustration and inconsistent toast styling in `AdminNewsTab`.
11. **Impact:** Inconsistent visual polish across operator auth and news management.
12. **Root Cause:** Partial variable edit in `auth.css` and local toast state in `AdminNewsTab`.
13. **Recommended Fix:** Set `--auth-blue-light: #60A5FA` (or unify operator theme), align `.auth-nav`/`.auth-select` to `--auth-bg`, and remove shadowed toast in `AdminNewsTab.jsx`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** `/admin` auth uses a cohesive palette and `AdminNewsTab` uses the shared `Toast` provider.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UI-M3-04`

### `UI-007`
1. **ID:** `UI-007`
2. **Category:** `UI`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Hardcoded Developer Names/Emails, `"Operator"` Student Copy & Misaligned `AdminRevisionModulesTab` Table
7. **File Path & Line Numbers:** `AdminDashboard.jsx:54,378`, `StudentHeader.jsx:84`, `StudentDashboardView.jsx:362`, `ContentManagerDashboard.jsx:78`, `StudentProfileView.jsx:43,96,108`, `AdminRevisionModulesTab.jsx:494-550`
8. **Observed Evidence:** Hardcoded `"Saumya"` & `"saumya14@gmail.com"` in `AdminDashboard.jsx`, `"kaju"` fallback in `StudentHeader`/`StudentDashboardView`, `"test"` fallback in `ContentManagerDashboard`, and `"Unnamed Operator"` / `"Operator Profile Settings"` / `"student credential telemetry"` in `StudentProfileView`. In `AdminRevisionModulesTab.jsx:494-550`, `<thead>` defines 7 columns (including `Platform`) while `<tbody>` renders 6 `<td>` cells, shifting `Status` and `Actions` left by 1 column.
9. **Reproduction Steps / Static Inspection Path:** Inspect fallback strings/copy in listed files and count `<th>` vs `<td>` in `AdminRevisionModulesTab.jsx:494-550`.
10. **Expected vs. Actual Behavior:** Expected: Dynamic `savedUser?.email`, neutral role fallbacks, student-appropriate profile copy, and aligned 7-column revision table. Actual: Developer test strings/emails leak into production UI and revision table columns misalign.
11. **Impact:** Unprofessional brand presentation, wrong admin email display, and misaligned admin revision table actions.
12. **Root Cause:** Prototype developer placeholders left in JSX and omitted `PlatformBadge` cell in `AdminRevisionModulesTab`.
13. **Recommended Fix:** Bind admin dropdown email to `savedUser?.email`, replace `"kaju"`/`"Saumya"`/`"test"` with neutral fallbacks, update `StudentProfileView` copy, and add the missing `<td>` (`PlatformBadge`) cell in `AdminRevisionModulesTab.jsx`.
14. **Estimated Effort:** `S` (45 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** Zero personal/test developer names or `"Operator"` student copy remain; `AdminRevisionModulesTab` renders 7 matching columns.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UI-M3-08`; `04-functional-and-user-journeys.md` (`FUNC-M4-16` table part)

### `UI-008`
1. **ID:** `UI-008`
2. **Category:** `UI`
3. **Priority:** `P3`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Duplicate Auth Logo, Legacy `student.css` Bloat & Mobile System UI / Login Dark Styling
7. **File Path & Line Numbers:** `hire_grid/src/components/auth/AuthLayout.jsx:17-21`, `AuthBrand.jsx:92-97`, `hire_grid/src/components/student/student.css:92-800`, `HireGridX/lib/main.dart:23-31`, `HireGridX/lib/features/auth/login_screen.dart:72-139`
8. **Observed Evidence:** Both `AuthLayout` navbar and `AuthBrand` render `/dark_logo.png` stacked vertically; `student.css` retains ~600 lines of unused `.std-sidebar*`/`.std-stats-grid` rules. On mobile, `main.dart:23-31` hardcodes light `SystemUiOverlayStyle` (`statusBarIconBrightness: Brightness.dark`, `warmCream` nav bar) regardless of `themeModeProvider`, and `login_screen.dart` hardcodes `AppColors.primaryGreen` header and `AppColors.textMuted` icons.
9. **Reproduction Steps / Static Inspection Path:** Inspect `AuthLayout.jsx`, `AuthBrand.jsx`, `student.css`, `main.dart:23-31`, `login_screen.dart:72-139`.
10. **Expected vs. Actual Behavior:** Expected: Single logo per auth viewport, pruned CSS, and theme-reactive mobile status/navigation bars. Actual: Redundant auth logo, dead CSS bloat, and dark-mode status bar mismatch on mobile.
11. **Impact:** Minor visual clutter, CSS maintenance overhead, and suboptimal mobile dark-mode status bar contrast.
12. **Root Cause:** Iterative layout changes leaving older DOM/CSS/system-bar configurations intact.
13. **Recommended Fix:** Remove duplicate logo in `AuthBrand`, prune unused `.std-*` CSS in `student.css`, and bind `SystemUiOverlayStyle` & `login_screen.dart` colors to current `ThemeMode`.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Single logo on auth routes; dead CSS removed; mobile dark mode renders light status-bar icons on dark surfaces.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UI-M3-07` (+ §2.5 `main.dart`/`login_screen.dart`)

---

## 8. User Experience Issues (`UX-001` – `UX-005`)

### `UX-001`
1. **ID:** `UX-001`
2. **Category:** `UX`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Dead Global Header Search Bars (`StudentHeader`, `AdminDashboard`, `ContentManagerDashboard`)
7. **File Path & Line Numbers:** `hire_grid/src/components/student/StudentHeader.jsx:47`, `hire_grid/src/pages/student/StudentDashboard.jsx:1241-1248`, `hire_grid/src/pages/admin/AdminDashboard.jsx:328`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:439`
8. **Observed Evidence:** `StudentDashboard` never passes `onSearch` to `StudentHeader`; `AdminDashboard` never passes `searchQuery` to child tabs; `ContentManagerDashboard` filters only overview preview tables and ignores `searchQuery` in all active tabs.
9. **Reproduction Steps / Static Inspection Path:** Trace `onSearch` in `StudentDashboard.jsx:1241` and `searchQuery` in `AdminDashboard.jsx:328` / `ContentManagerDashboard.jsx:439`.
10. **Expected vs. Actual Behavior:** Expected: Top-bar search inputs filter or jump to matching modules, companies, or admin records. Actual: Typing/submitting in Student and Admin headers has zero effect.
11. **Impact:** Prominent search bars mislead users and staff into thinking search is broken.
12. **Root Cause:** Header UI redesign added search inputs without wiring global search handlers.
13. **Recommended Fix:** Implement global quick-search dropdown/filtering in `StudentDashboard`, `AdminDashboard`, and `ContentManagerDashboard` (or hide unbacked search inputs).
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** Coordinate with `RESP-004`
16. **Acceptance Criteria:** Submitting/typing in every visible header search bar displays filtered results or navigates to matching items.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UX-M3-05`

### `UX-002`
1. **ID:** `UX-002`
2. **Category:** `UX`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Broken & Unreachable Admin / Content Manager Sidebar Navigation (8 Orphan Workspaces)
7. **File Path & Line Numbers:** `hire_grid/src/pages/admin/AdminDashboard.jsx:185-290,387-467`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:366,742,947`
8. **Observed Evidence:** In `AdminDashboard.jsx`, `"Content Managers"` (`211`) and `"Admins & Staff"` (`218`) both set `("people", "users")` without passing sub-tab selection; `"Announcements"` opens `AdminFeedbacksTab`; `AdminOverviewTab` quick-link `"14. Analytics"` targets non-existent `monitoring/analytics`; and `AdminSystemHealthTab`, `HierarchyBuilder`, `AdminPlacementMissionTab`, `AdminMaintenanceTab`, `AdminAccessRequestsTab`, `AdminNotificationsTab`, and `AdminPremiumAnalyticsTab` lack sidebar entries. In `ContentManagerDashboard.jsx`, `"Questions"` (`366`) sets `"modules-manager"` (never highlighting `"questions"`), and `HierarchyBuilder` (`activeTab === "learning"`) is unreachable from the sidebar.
9. **Reproduction Steps / Static Inspection Path:** Inspect `SidebarItem` `onClick` handlers and conditional view branches in `AdminDashboard.jsx` and `ContentManagerDashboard.jsx`.
10. **Expected vs. Actual Behavior:** Expected: Every sidebar entry navigates to its exact workspace/sub-tab with accurate active highlighting, and all active tabs are reachable. Actual: Duplicate/misrouted links and 8 unreachable workspaces across Admin and CM consoles.
11. **Impact:** Operators cannot access Hierarchy Builder, Placement Missions, System Health, Maintenance, Notifications, Access Requests, or Premium Analytics from sidebar navigation.
12. **Root Cause:** Sidebar redesign dropped navigation items while keeping lazy-loaded view branches in code.
13. **Recommended Fix:** Pass `initialSubTab` props into `AdminUsersTab`, add sidebar links for all active tabs (`HierarchyBuilder`, `PlacementMission`, `SystemHealth`, `Maintenance`, `AccessRequests`, `Notifications`, `PremiumAnalytics`), fix `"Announcements"` / `"14. Analytics"`, and fix `"Questions"` + `"Hierarchy Builder"` in `ContentManagerDashboard`.
14. **Estimated Effort:** `M` (2-3 hours)
15. **Dependencies:** `FUNC-005`
16. **Acceptance Criteria:** Every Admin/CM sidebar item opens a distinct workspace with accurate active state; zero unreachable active tabs remain.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UX-M3-06`; `04-functional-and-user-journeys.md` (`FUNC-M4-11` sidebar, `FUNC-M4-16`)

### `UX-003`
1. **ID:** `UX-003`
2. **Category:** `UX`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Hardcoded Signup Branch Dropdowns (Web vs Mobile Mismatch) & Hidden `/admin` Easter-Egg Link
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentAuth.jsx:311-323,501-515`, `HireGridX/lib/features/auth/signup_screen.dart:25-33`, `hire_grid_backend/src/routes/api.routes.js:23`
8. **Observed Evidence:** Web `StudentAuth` hardcodes 7 branch names (`Computer Engineering/IT`), Mobile `SignUpScreen` hardcodes 6 different branch names (`Computer Engineering`, `Information Technology`), and `GET /api/branches/active` requires authentication (`api.routes.js:23`)—forcing static mismatched lists that never match DB `branches.id`. Meanwhile `StudentAuth.jsx:311-323` embeds `<a href="/admin">श्री हरिवंश 💚</a>` in the public student navbar.
9. **Reproduction Steps / Static Inspection Path:** Inspect `StudentAuth.jsx:311-323,501-515`, `signup_screen.dart:25-33`, `api.routes.js:23`.
10. **Expected vs. Actual Behavior:** Expected: Public signup populates active branches dynamically from backend (`branches.id` + `name`), and public navbar shows no cryptic `/admin` link. Actual: Static mismatched branch strings force post-signup branch modals/nulls and navbar leaks `/admin`.
11. **Impact:** Onboarding friction, wrong/null branch assignments, and unprofessional public navbar link.
12. **Root Cause:** `/branches/active` placed behind `authenticate` and developer `/admin` shortcut left in header.
13. **Recommended Fix:** Expose `GET /api/branches/public` (platform-filtered active branches) for Web & Mobile signup forms, send `branchId` on signup (`FUNC-004`), and remove `<a href="/admin">श्री हरिवंश 💚</a>` from `StudentAuth.jsx`.
14. **Estimated Effort:** `S` (2 hours)
15. **Dependencies:** `FUNC-004`, `SEO-003`
16. **Acceptance Criteria:** Web & Mobile signup forms load identical active branches from API; public student navbar has zero `/admin` link.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` (`UX-M3-03` branch/link); `13-product-and-ux-completeness.md` (`PROD-M2-02` signup strings)

### `UX-004`
1. **ID:** `UX-004`
2. **Category:** `UX`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Student Sidebar `"Device & Security"` Label Mismatch (`StudentProfileView`)
7. **File Path & Line Numbers:** `hire_grid/src/components/student/StudentSidebar.jsx:28`, `hire_grid/src/components/student/StudentProfileView.jsx:1-224`
8. **Observed Evidence:** `StudentSidebar` labels target `"profile"` as `"Device & Security"`, while `StudentProfileView` displays only education/name fields with zero registered-device management or password/security controls.
9. **Reproduction Steps / Static Inspection Path:** Compare `StudentSidebar.jsx:28` with `StudentProfileView.jsx`.
10. **Expected vs. Actual Behavior:** Expected: Sidebar label accurately reflects destination content (or profile includes registered device/password controls). Actual: Label advertises security controls absent on destination page.
11. **Impact:** Students looking to view registered devices or change security settings hit a dead end.
12. **Root Cause:** Sidebar label renamed without implementing corresponding profile controls.
13. **Recommended Fix:** Add Registered Devices / Password Security panel to `StudentProfileView` or rename sidebar item to `"My Profile"`.
14. **Estimated Effort:** `S`–`M` (1-3 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Sidebar label and `StudentProfileView` capabilities match cleanly.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UX-M3-07`

### `UX-005`
1. **ID:** `UX-005`
2. **Category:** `UX`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Native `window.confirm()` During Exam & Broken `ConfirmDialog` `confirmLabel` Prop
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentDashboard.jsx:820`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:1179,1188`, `hire_grid/src/components/admin/AdminExamsTab.jsx:365`, `hire_grid/src/components/common/ConfirmDialog.jsx:10`
8. **Observed Evidence:** `StudentDashboard.jsx:820` triggers native browser `window.confirm("Are you sure you want to finish and submit your test?")` inside a fullscreen anti-cheat exam. `ContentManagerDashboard` and `AdminExamsTab` pass `confirmLabel="..."` instead of `ConfirmDialog`'s `confirmText` prop.
9. **Reproduction Steps / Static Inspection Path:** Compare `ConfirmDialog.jsx:10` prop name against callers.
10. **Expected vs. Actual Behavior:** Expected: In-app accessible `ConfirmDialog` preserving fullscreen and displaying contextual labels (`"Delete Company"`, `"Delete Exam"`). Actual: `window.confirm` disrupts fullscreen; delete modals fall back to generic `"Confirm"`.
11. **Impact:** Exam fullscreen/blur disruption on submit and unclear destructive-action labels in Admin/CM consoles.
12. **Root Cause:** Legacy `window.confirm` call and prop-name mismatch (`confirmLabel` vs `confirmText`).
13. **Recommended Fix:** Replace `window.confirm` with `ConfirmDialog` in `StudentDashboard.jsx` and change `confirmLabel` to `confirmText` in callers.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** `A11Y-001`
16. **Acceptance Criteria:** Exam submission opens in-app `ConfirmDialog` without fullscreen exit; delete dialogs display contextual confirm button labels.
17. **Source Report / Draft ID:** `02-ui-ux-visual-audit.md` / `UX-M3-08`

---

## 9. Responsive Design Issues (`RESP-001` – `RESP-007`)

### `RESP-001`
1. **ID:** `RESP-001`
2. **Category:** `RESP`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Student Login 2FA OTP Verification Row (`320px`, `375px`, `390px`)
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentAuth.jsx:354-386`, `hire_grid/src/components/auth/auth.css:674-696`
8. **Observed Evidence:** Six OTP inputs hardcode `width: "48px"` and `gap: "10px"` (`6×48 + 5×10 = 338px` total) inside `.auth-card` (`padding: 24px 16px`) and `.auth-main` (`padding: 16px 12px`), yielding inner widths of `264px` (`320px`), `319px` (`375px`), and `334px` (`390px`).
9. **Reproduction Steps / Static Inspection Path:** Sum fixed pixel widths/gaps (`338px`) against container inner widths at `320px`, `375px`, and `390px` viewports.
10. **Expected vs. Actual Behavior:** Expected: All 6 OTP boxes fit inside `320px`–`390px` viewports with zero horizontal overflow. Actual: Overflows card/viewport by `74px` (`320px`), `19px` (`375px`), and `4px` (`390px`).
11. **Impact:** Clips or forces horizontal scrolling on mobile phones during OTP entry.
12. **Root Cause:** Fixed inline pixel width (`48px`) and gap (`10px`) instead of responsive CSS grid sizing.
13. **Recommended Fix:** Replace fixed widths with `grid grid-cols-6 gap-1.5 sm:gap-2.5 max-w-[330px] mx-auto` and `w-full min-w-0` inputs.
14. **Estimated Effort:** `S` (30 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** 6-box OTP row renders with zero horizontal overflow at `320px`–`1920px` (verified in browser once dependencies installed).
17. **Source Report / Draft ID:** `03-responsive-design-audit.md` / `RESP-M3-01`

### `RESP-002`
1. **ID:** `RESP-002`
2. **Category:** `RESP`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Admin & Content Manager Top Header & `w-screen` Shell (`320px`–`430px`, `1920px`)
7. **File Path & Line Numbers:** `hire_grid/src/pages/admin/AdminDashboard.jsx:310,327`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:289,438`
8. **Observed Evidence:** Root containers use `w-screen`; header search wrappers hardcode `w-64 sm:w-80 md:w-96` (`256px` min width) beside menu button (`32px`), `ThemeToggle` (`56px`), avatar (`32px`), gaps, and padding (`40px`), requiring `~440px` minimum width.
9. **Reproduction Steps / Static Inspection Path:** Sum horizontal header child widths at `320px`, `375px`, `390px`, `430px`.
10. **Expected vs. Actual Behavior:** Expected: Header controls flex/collapse cleanly on mobile (`320px`–`430px`) without clipping or scrollbar overflow. Actual: Header overflows/clips on all mobile viewports and `w-screen` risks `1920px` horizontal scrollbar overflow.
11. **Impact:** Theme toggle and user menu clip off-screen on mobile operator views.
12. **Root Cause:** Fixed `w-64` search wrapper without `min-w-0 flex-1` or mobile collapse.
13. **Recommended Fix:** Replace `w-screen` with `w-full overflow-x-hidden` and change search wrapper to `flex-1 min-w-0 max-w-md` (or collapse behind icon `<640px`).
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** Zero horizontal overflow across `320px`–`1920px` on Admin and CM headers.
17. **Source Report / Draft ID:** `03-responsive-design-audit.md` / `RESP-M3-02`

### `RESP-003`
1. **ID:** `RESP-003`
2. **Category:** `RESP`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Student Dashboard Tablet Sidebar Breakpoint Mismatch (`768px`)
7. **File Path & Line Numbers:** `hire_grid/src/pages/student/StudentDashboard.jsx:224,236,243`, `hire_grid/src/components/student/StudentSidebar.jsx:31`
8. **Observed Evidence:** `StudentDashboard` initializes `isMobile` at `< 768` (`224`) and `sidebarOpen` at `>= 768` (`236`), whereas `resize` checks `< 1024` (`243`) and `StudentSidebar` applies `lg:sticky` (`1024px`).
9. **Reproduction Steps / Static Inspection Path:** Evaluate initial state at `window.innerWidth === 768`.
10. **Expected vs. Actual Behavior:** Expected: At `768px`, sidebar starts closed as drawer with backdrop (matching `lg:sticky` `1024px` breakpoint). Actual: Sidebar opens in `fixed` overlay mode with `isMobile === false` (no backdrop), overlapping the left `256px` of content.
11. **Impact:** Broken layout overlap on `768px` tablets on first load.
12. **Root Cause:** Mixed `768px` (`md`) and `1024px` (`lg`) thresholds between initial state, resize listener, and Tailwind classes.
13. **Recommended Fix:** Align initial `isMobile` and `sidebarOpen` checks to `< 1024` (`>= 1024`).
14. **Estimated Effort:** `S` (15 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** At `768px`, sidebar initializes closed as a toggleable drawer with backdrop.
17. **Source Report / Draft ID:** `03-responsive-design-audit.md` / `RESP-M3-03`

### `RESP-004`
1. **ID:** `RESP-004`
2. **Category:** `RESP`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Student Header Search Hidden Below `640px` (`320px`–`430px`)
7. **File Path & Line Numbers:** `hire_grid/src/components/student/StudentHeader.jsx:47`
8. **Observed Evidence:** Search `<form>` uses `hidden sm:block`, completely hiding search below `640px`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `StudentHeader.jsx:47` Tailwind classes.
10. **Expected vs. Actual Behavior:** Expected: Mobile users can toggle search from header. Actual: Search disappears completely on `320px`–`430px` phones.
11. **Impact:** Mobile students lose header search affordance.
12. **Root Cause:** Responsive hiding without a mobile toggle button.
13. **Recommended Fix:** Add mobile search icon toggle (`sm:hidden`) expanding an inline search bar below header (paired with `UX-001`).
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** `UX-001`
16. **Acceptance Criteria:** Search is accessible on `320px`–`430px` without header crowding.
17. **Source Report / Draft ID:** `03-responsive-design-audit.md` / `RESP-M3-04`

### `RESP-005`
1. **ID:** `RESP-005`
2. **Category:** `RESP`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** `PlatformFilterTabs` Overflow & `ContentManagerDashboard` Tablet Breakpoint
7. **File Path & Line Numbers:** `hire_grid/src/components/admin/PlatformSelector.jsx:96`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:299`
8. **Observed Evidence:** `PlatformFilterTabs` uses `w-fit` without `flex-wrap`/`overflow-x-auto` (`96`), risking overflow on `320px`; `ContentManagerDashboard` uses `md:` (`768px`) persistent sidebar (`299`) inconsistent with `lg:` (`1024px`) in `AdminDashboard` and `StudentSidebar`.
9. **Reproduction Steps / Static Inspection Path:** Inspect container classes in `PlatformSelector.jsx:96` and `ContentManagerDashboard.jsx:299`.
10. **Expected vs. Actual Behavior:** Expected: Wrapping/scrollable filter tabs at `320px` and consistent `lg:` tablet drawer across all 3 dashboards. Actual: Unwrapped filter pills and cramped `512px` CM content width at `768px`.
11. **Impact:** Tight/overflowing filter bars on small phones and cramped `768px` CM console.
12. **Root Cause:** Missing `flex-wrap max-w-full` and inconsistent `md:` vs `lg:` sidebar breakpoints.
13. **Recommended Fix:** Add `flex-wrap max-w-full` to `PlatformFilterTabs` and align `ContentManagerDashboard` to `lg:` (`1024px`).
14. **Estimated Effort:** `S` (30 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** `PlatformFilterTabs` fits `320px`; all 3 web dashboards share `lg:` (`1024px`) sidebar behavior.
17. **Source Report / Draft ID:** `03-responsive-design-audit.md` / `RESP-M3-05`

### `RESP-006`
1. **ID:** `RESP-006`
2. **Category:** `RESP`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Flutter Mobile (`HireGridX`) Portrait Lock & Unbounded Exam Palette Bottom Sheet
7. **File Path & Line Numbers:** `HireGridX/lib/main.dart:19-22`, `HireGridX/lib/features/exam/exam_screen.dart:154-205`
8. **Observed Evidence:** `SystemChrome.setPreferredOrientations([portraitUp, portraitDown])` disables landscape globally; `ExamScreen._showQuestionPaletteBottomSheet` puts `GridView.builder(shrinkWrap: true, ...)` inside an unconstrained `Column(mainAxisSize: MainAxisSize.min)`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `main.dart:19-22` and `exam_screen.dart:154-205` for >25-question exams.
10. **Expected vs. Actual Behavior:** Expected: Landscape layouts supported and bounded scrollable question palette sheet. Actual: Landscape locked out; 30–100 question palettes overflow bottom sheet vertically.
11. **Impact:** Tablet/landscape users blocked; exam palette overflows/clips on longer tests.
12. **Root Cause:** Global portrait lock and unbounded `shrinkWrap` `GridView` inside `BottomSheet`.
13. **Recommended Fix:** Bound bottom sheet height (`maxHeight: MediaQuery.of(context).size.height * 0.6`) with `Flexible(child: GridView.builder(...))` and enable responsive landscape layouts.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** Flutter SDK to test
16. **Acceptance Criteria:** 100-question palette scrolls cleanly without RenderFlex overflow; landscape renders cleanly.
17. **Source Report / Draft ID:** `03-responsive-design-audit.md` / `RESP-M3-06`

### `RESP-007`
1. **ID:** `RESP-007`
2. **Category:** `RESP`
3. **Priority:** `P3`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Admin Drawers, Overview Donut Chart & Wizard Grids (`320px`–`375px`)
7. **File Path & Line Numbers:** `AdminPaymentRequestsTab.jsx:255`, `AdminDeviceRequestsTab.jsx:150`, `AdminFeedbacksTab.jsx:155`, `AdminUsersTab.jsx:880`, `AdminOverviewTab.jsx:466`, `AdminPlansTab.jsx:605`
8. **Observed Evidence:** Drawers hardcode `p-8`; `AdminOverviewTab` donut+legend uses `flex-row` at all widths (`466`); `AdminPlansTab` step-5 review uses `grid-cols-2` without `sm:` (`605`).
9. **Reproduction Steps / Static Inspection Path:** Measure drawer padding (`64px`) and row/grid columns at `320px`–`375px`.
10. **Expected vs. Actual Behavior:** Expected: `p-5 sm:p-8` drawers and `flex-col sm:flex-row` / `grid-cols-1 sm:grid-cols-2` stacking on narrow phones. Actual: Cramped content columns at `320px`–`375px`.
11. **Impact:** Reduced readability on mobile admin views.
12. **Root Cause:** Desktop padding/grid classes applied without mobile breakpoints.
13. **Recommended Fix:** Add `p-5 sm:p-8`, `flex-col sm:flex-row`, and `grid-cols-1 sm:grid-cols-2`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** Drawers, charts, and plan wizard summaries render comfortably at `320px` and `375px`.
17. **Source Report / Draft ID:** `03-responsive-design-audit.md` / `RESP-M3-07`

---

## 10. Accessibility Issues (WCAG 2.2 AA) (`A11Y-001` – `A11Y-008`)

### `A11Y-001`
1. **ID:** `A11Y-001`
2. **Category:** `A11Y`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** All Modals & Slide-Out Drawers (`ConfirmDialog`, Exam, Admin)
7. **File Path & Line Numbers:** `ConfirmDialog.jsx:15-43`, `StudentDashboard.jsx:1441-1595,2200-2414`, `AdminUsersTab.jsx:755-1065`, `AdminPaymentRequestsTab.jsx:250-346`, `AdminDeviceRequestsTab.jsx:142-230`, `AdminFeedbacksTab.jsx:147-214`, `AdminNewsTab.jsx:395-596`, `AdminExamsTab.jsx:290-360`, `PlatformSelector.jsx:200-238`
8. **Observed Evidence:** Overlay dialogs render plain `<div>` containers without `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, initial focus placement, Escape dismissal (except `showNavigator`), or focus restoration.
9. **Reproduction Steps / Static Inspection Path:** Inspect modal/drawer JSX across listed files.
10. **Expected vs. Actual Behavior:** Expected: WCAG 2.2 AA dialog semantics, focus trap, Escape close, and trigger focus restoration. Actual: Tab escapes behind overlays and screen readers receive no dialog context.
11. **Impact:** Blocks keyboard and screen-reader users across destructive confirmations, approvals, and exam overlays.
12. **Root Cause:** Custom `div` overlays written without a shared accessible dialog primitive.
13. **Recommended Fix:** Create `<AccessibleModal>` / `<AccessibleDrawer>` wrapping ARIA dialog attributes, focus trapping, Escape dismissal, and focus restoration.
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Every modal/drawer exposes `role="dialog"` + `aria-modal="true"`, traps Tab focus, closes on Escape, and restores focus.
17. **Source Report / Draft ID:** `09-accessibility-audit.md` / `A11Y-M3-01`

### `A11Y-002`
1. **ID:** `A11Y-002`
2. **Category:** `A11Y`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Password Visibility Toggle (`PasswordInput.jsx`)
7. **File Path & Line Numbers:** `hire_grid/src/components/auth/PasswordInput.jsx:44`
8. **Observed Evidence:** `<button type="button" className="auth-input-eye" ... tabIndex={-1}>` removes the toggle button from keyboard Tab order.
9. **Reproduction Steps / Static Inspection Path:** Inspect `PasswordInput.jsx:40-50`.
10. **Expected vs. Actual Behavior:** Expected: Keyboard users Tab to the eye button and press Enter/Space to toggle visibility (WCAG 2.1.1). Actual: Unreachable via keyboard (`tabIndex={-1}`).
11. **Impact:** Violates WCAG 2.1.1 Level A keyboard operability on login/signup forms.
12. **Root Cause:** `tabIndex={-1}` hardcoded on toggle button.
13. **Recommended Fix:** Remove `tabIndex={-1}` and style `:focus-visible` outline on `.auth-input-eye`.
14. **Estimated Effort:** `S` (15 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** Eye toggle is Tab-focusable, displays visible focus ring, and toggles via Enter/Space.
17. **Source Report / Draft ID:** `09-accessibility-audit.md` / `A11Y-M3-02`

### `A11Y-003`
1. **ID:** `A11Y-003`
2. **Category:** `A11Y`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Form Labels, OTP Boxes, Table Controls & Icon Buttons
7. **File Path & Line Numbers:** `AuthInput.jsx:21-36`, `PasswordInput.jsx:24-39`, `StudentAuth.jsx:354-386,502,519`, `StudentProfileView.jsx:101-190`, `StudentFeedbackView.jsx:57-77`, `PremiumPurchaseView.jsx:307-390`, `DataTable.jsx:90,159,173,182`, `Toast.jsx:87`, `HireGridX/lib/features/dashboard/dashboard_screen.dart:74`
8. **Observed Evidence:** `<label>` elements lack `htmlFor` matching `<input id>`; 6 OTP boxes lack `aria-label`; `DataTable` search/page-size/pagination buttons lack accessible labels; `Toast` close button lacks `aria-label`; Flutter avatar `InkWell` lacks `Semantics`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `<label>`, `<input>`, `<select>`, and icon-only buttons in listed files.
10. **Expected vs. Actual Behavior:** Expected: Programmatic `<label htmlFor>` or `aria-label` on every control (WCAG 1.3.1, 4.1.2). Actual: Screen readers announce unlabeled inputs and buttons.
11. **Impact:** Assistive tech users cannot identify form inputs, OTP digit positions, table controls, or dismiss buttons.
12. **Root Cause:** Visual labels omitted `htmlFor`/`id` wiring and icon buttons omitted `aria-label`.
13. **Recommended Fix:** Wire `useId()` `htmlFor`/`id`/`aria-describedby` in form controls; add `aria-label` to OTP boxes, `DataTable` controls, `Toast` dismiss button, and Flutter `Semantics`.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Zero unlabeled form fields or icon-only buttons across Auth, Student, Admin, and Mobile UIs.
17. **Source Report / Draft ID:** `09-accessibility-audit.md` / `A11Y-M3-03`

### `A11Y-004`
1. **ID:** `A11Y-004`
2. **Category:** `A11Y`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Non-Keyboard Interactive Cards & Sortable Table Headers
7. **File Path & Line Numbers:** `StudentCompaniesView.jsx:67`, `StudentHierarchyView.jsx:256`, `StudentDashboardView.jsx:197-262,283`, `AdminCompaniesTab.jsx:532`, `DataTable.jsx:111-116`, `SortableItem.jsx:25`
8. **Observed Evidence:** Clickable `<div onClick={...}>` cards and `<th onClick={...}>` sort headers lack `<button>`, `tabIndex`, `onKeyDown`, or `aria-sort`.
9. **Reproduction Steps / Static Inspection Path:** Inspect interactive container elements in listed lines.
10. **Expected vs. Actual Behavior:** Expected: Native `<button>` triggers and `aria-sort` on sortable `<th>`. Actual: Completely unreachable via keyboard.
11. **Impact:** Keyboard users cannot select companies, navigate hierarchy topics, use quick cards, or sort tables.
12. **Root Cause:** Click handlers bound directly to `<div>` and `<th>` elements.
13. **Recommended Fix:** Use native `<button>` controls for card actions and inside sortable `<th>` headers with `aria-sort`.
14. **Estimated Effort:** `M` (3 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** All directory/hierarchy cards and table sort headers operate via Tab + Enter/Space.
17. **Source Report / Draft ID:** `09-accessibility-audit.md` / `A11Y-M3-04`

### `A11Y-005`
1. **ID:** `A11Y-005`
2. **Category:** `A11Y`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Document Landmarks & Heading Hierarchy (`AuthBrand`, `StudentDashboard`, Subviews)
7. **File Path & Line Numbers:** `AuthBrand.jsx:113`, `StudentDashboard.jsx:1251`, `StudentCompaniesView.jsx:144,218`, `StudentProfileView.jsx:66`
8. **Observed Evidence:** `AuthBrand` uses `<div><span>` instead of `<h1>`; `StudentDashboard` uses `<div className="std-content-scroll">` instead of `<main>` and omits `<h1>` on non-exam views; subviews skip heading levels (`h2 -> h4`/`h5`).
9. **Reproduction Steps / Static Inspection Path:** Trace `<main>` and `<h1..h6>` tags across auth and student routes.
10. **Expected vs. Actual Behavior:** Expected: One `<main>` landmark and sequential `h1 -> h2 -> h3` heading outline per view. Actual: Missing `<main>`, missing `<h1>`, and skipped heading levels.
11. **Impact:** Degrades screen-reader landmark and heading navigation.
12. **Root Cause:** Visual font sizing styled on `<div>`/`<h4>` without semantic outline structure.
13. **Recommended Fix:** Use `<main>` for primary view containers, render `<h1>` per active view, and normalize `h1 -> h2 -> h3`.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Every view has one `<main>`, one `<h1>`, and zero skipped heading levels.
17. **Source Report / Draft ID:** `09-accessibility-audit.md` / `A11Y-M3-05`

### `A11Y-006`
1. **ID:** `A11Y-006`
2. **Category:** `A11Y`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Static WCAG 2.2 AA Color Contrast Failures (`auth.css`, `StudentAuth`, `StudentCompaniesView`, `StudentHierarchyView`)
7. **File Path & Line Numbers:** `auth.css:27,29`, `StudentAuth.jsx:314`, `StudentCompaniesView.jsx:264`, `StudentHierarchyView.jsx:467`
8. **Observed Evidence:** `--auth-text-dim: #6B7280` on `#1F2937` (`3.08:1`) and `#111827` (`3.65:1`); `--auth-error: #B91C1C` on `#1F2937` (`2.21:1`); `StudentAuth` navbar link `rgba(148,163,184,0.40)` (`~2.5:1`); `StudentCompaniesView`/`StudentHierarchyView` `text-amber-400` (`#FBBF24`) on `#FFFFFF` (`1.67:1`).
9. **Reproduction Steps / Static Inspection Path:** Compute WCAG relative luminance ratios for listed color pairs.
10. **Expected vs. Actual Behavior:** Expected: `>= 4.5:1` for normal text (WCAG 1.4.3 AA). Actual: Measured static pairs range from `1.67:1` to `3.65:1`.
11. **Impact:** Low-vision users cannot read inline auth errors, dim labels, or unlock CTA buttons in light mode.
12. **Root Cause:** Dark-only amber/dim tokens used without contrast checks or light-mode overrides.
13. **Recommended Fix:** Update `--auth-text-dim` to `#9CA3AF`/`#CBD5E1`, `--auth-error` to `#FCA5A5`, and amber buttons to `text-amber-700 dark:text-amber-400`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** `UI-001`
16. **Acceptance Criteria:** All static text/surface pairs meet `>= 4.5:1` (with live computed contrast re-verified once browser runtime available).
17. **Source Report / Draft ID:** `09-accessibility-audit.md` / `A11Y-M3-06`

### `A11Y-007`
1. **ID:** `A11Y-007`
2. **Category:** `A11Y`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Focus Indicators, `prefers-reduced-motion` & Live Regions (`Toast`, Loaders, Auth)
7. **File Path & Line Numbers:** `StudentAuth.jsx:377`, `DataTable.jsx:96`, `Toast.jsx:78,119`, `ProgressCircuitLoader.jsx`, `DashboardLoader.jsx`, `ErrorBoundary.jsx`, `auth.css:89,393`
8. **Observed Evidence:** `outline: none` / `outline-none` lacks `:focus-visible` ring; `ToastContainer` lacks `aria-live="polite"`; `ToastItem` forces `role="alert"` on non-errors; `animate-spin`/`pulse`/`bounce`/`ping` & `.auth-*-dot` ignore `prefers-reduced-motion`.
9. **Reproduction Steps / Static Inspection Path:** Inspect focus rules, `Toast.jsx`, and `@media (prefers-reduced-motion: reduce)` coverage.
10. **Expected vs. Actual Behavior:** Expected: Global `:focus-visible` rings, `aria-live="polite"` toast container (`role="status"` for non-errors), and reduced-motion support. Actual: Invisible keyboard focus on inputs/buttons and unthrottled animations.
11. **Impact:** Keyboard users lose focus visibility; screen readers miss updates; motion-sensitive users face continuous animations.
12. **Root Cause:** Local `outline-none` resets and partial reduced-motion media queries.
13. **Recommended Fix:** Add global `:focus-visible` ring and `@media (prefers-reduced-motion: reduce)` rules in `index.css`; add `aria-live="polite"` to `ToastContainer` and `role="status"` for info/success toasts.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Tab navigation shows clear focus rings on all controls; reduced-motion disables decorative animations; toasts announce properly.
17. **Source Report / Draft ID:** `09-accessibility-audit.md` / `A11Y-M3-07`

### `A11Y-008`
1. **ID:** `A11Y-008`
2. **Category:** `A11Y`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Minimum Touch / Pointer Target Size (`AdminOverviewTab`, `AdminSettingsTab`, `AdminPlansTab`, `Toast`)
7. **File Path & Line Numbers:** `AdminOverviewTab.jsx:640,647`, `AdminSettingsTab.jsx:126`, `AdminPlansTab.jsx:441`, `Toast.jsx:87`
8. **Observed Evidence:** Approve/Reject buttons (`w-5 h-5` = `20×20px`), QR delete buttons (`20×20px` and `16×16px`), and Toast dismiss button (`20×20px`) fall below WCAG 2.2 SC 2.5.8 (`24×24px` minimum) and mobile `44×44px` targets.
9. **Reproduction Steps / Static Inspection Path:** Inspect icon button dimensions in listed lines.
10. **Expected vs. Actual Behavior:** Expected: `>= 24×24px` minimum (`44×44px` on mobile touch). Actual: `16×16px`–`20×20px` hit boxes.
11. **Impact:** High mis-tap rate and motor-accessibility barrier.
12. **Root Cause:** Icon buttons sized solely by icon width/height without padding.
13. **Recommended Fix:** Expand button targets to `min-w-[32px] min-h-[32px]` (`44×44px` on mobile) with `aria-label`.
14. **Estimated Effort:** `S` (30 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** All interactive buttons measure at least `24×24px` (WCAG 2.2 AA 2.5.8) and `>= 44×44px` on mobile.
17. **Source Report / Draft ID:** `09-accessibility-audit.md` / `A11Y-M3-08`

---

## 11. SEO & Discoverability Issues (`SEO-001` – `SEO-003`)

### `SEO-001`
1. **ID:** `SEO-001`
2. **Category:** `SEO`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Public HTML Metadata & Social Cards (`index.html`, `/`)
7. **File Path & Line Numbers:** `hire_grid/index.html:1-54`
8. **Observed Evidence:** `index.html` defines only `<title>HireGrid</title>` (inconsistent with `"HireGridX"` UI brand) with zero `<meta name="description">`, zero Open Graph (`og:*`), zero Twitter Card (`twitter:*`), zero `<link rel="canonical">`, and zero JSON-LD structured data.
9. **Reproduction Steps / Static Inspection Path:** Inspect `hire_grid/index.html:1-54`.
10. **Expected vs. Actual Behavior:** Expected: Rich public title, meta description, canonical link, OG/Twitter cards, and `WebApplication` JSON-LD. Actual: Bare `<title>HireGrid</title>` shared across all SPA routes.
11. **Impact:** Weak organic search snippets and broken link previews on messaging/social apps.
12. **Root Cause:** Default Vite `index.html` template never enhanced for SEO/social sharing.
13. **Recommended Fix:** Add meta description, canonical, OG/Twitter tags, `WebApplication` JSON-LD, and route-level `document.title` updates.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** Confirm canonical production domain
16. **Acceptance Criteria:** `/` serves valid meta description, canonical, OG, Twitter, and JSON-LD tags with `"HireGridX"` branding.
17. **Source Report / Draft ID:** `10-seo-and-discoverability.md` / `SEO-M3-01`

### `SEO-002`
1. **ID:** `SEO-002`
2. **Category:** `SEO`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Crawl Directives, Private Dashboard `noindex`, `sitemap.xml` & Soft-404s
7. **File Path & Line Numbers:** `hire_grid/public/` (missing `robots.txt` & `sitemap.xml`), `hire_grid/vercel.json:2-7`, `hire_grid/src/App.jsx:161`
8. **Observed Evidence:** `public/robots.txt` and `public/sitemap.xml` do not exist; `vercel.json` emits no `X-Robots-Tag: noindex, nofollow` headers for `/admin`, `/student-dashboard`, `/placement-mission`, `/admin-dashboard`, or `/content-manager-dashboard`, and rewrites `/(.*)` to `/index.html` (`200 OK`) while `App.jsx:161` redirects `*` to `/`.
9. **Reproduction Steps / Static Inspection Path:** Check `Test-Path` on `public/robots.txt`/`sitemap.xml`, `vercel.json:2-7`, `App.jsx:153-162`.
10. **Expected vs. Actual Behavior:** Expected: `robots.txt` + `sitemap.xml` present, private/staff routes emit `X-Robots-Tag: noindex, nofollow`, and unknown URLs render Not Found with `noindex`. Actual: Private/`/admin` URLs are crawlable `200 OK` shells and unknown paths yield soft 404s.
11. **Impact:** Search engines can index `/admin` and private dashboard shells and record soft 404s.
12. **Root Cause:** Generic SPA rewrite config without crawl-control headers or dedicated 404 route.
13. **Recommended Fix:** Add `public/robots.txt` & `public/sitemap.xml` (public `/` only), add `X-Robots-Tag: noindex, nofollow` headers in `vercel.json` for `/admin` and private routes, and render a `NotFound` component with `noindex` on `*`.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** Final canonical domain for `sitemap.xml`
16. **Acceptance Criteria:** `robots.txt` & `sitemap.xml` resolve cleanly; private/`/admin` routes emit `X-Robots-Tag: noindex, nofollow`; unknown routes render `NotFound`.
17. **Source Report / Draft ID:** `10-seo-and-discoverability.md` / `SEO-M3-02`

### `SEO-003`
1. **ID:** `SEO-003`
2. **Category:** `SEO`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Public Page CSR Crawlability & Navbar Link to `/admin`
7. **File Path & Line Numbers:** `hire_grid/index.html:46-50`, `hire_grid/src/pages/student/StudentAuth.jsx:311-323`, `hire_grid/src/components/auth/AuthBrand.jsx:113`
8. **Observed Evidence:** `index.html` body contains only `.pre-boot-spinner` prior to JS hydration; `AuthBrand` uses `<div><span>` instead of `<h1>`; `StudentAuth.jsx:311-323` exposes `<a href="/admin">श्री हरिवंश 💚</a>` in the public navbar.
9. **Reproduction Steps / Static Inspection Path:** Inspect `index.html:46-50`, `StudentAuth.jsx:311-323`, `AuthBrand.jsx:113`.
10. **Expected vs. Actual Behavior:** Expected: Semantic public `<h1>`, crawlable public summary on `/`, and no public navbar link to `/admin`. Actual: Empty pre-boot shell and non-descriptive anchor exposing `/admin`.
11. **Impact:** Weak organic discoverability and unnecessary crawler exposure of `/admin`.
12. **Root Cause:** Pure CSR auth entry with developer link to `/admin`.
13. **Recommended Fix:** Remove `<a href="/admin">श्री हरिवंश 💚</a>` (`UX-003`), promote hero headline to `<h1>`, and optionally pre-render public landing content if organic search is a goal.
14. **Estimated Effort:** `S`–`M` (1-3 hours)
15. **Dependencies:** `UX-003`, `SEO-001`
16. **Acceptance Criteria:** Zero link to `/admin` on public `/` navbar; semantic `<h1>` present on public view.
17. **Source Report / Draft ID:** `10-seo-and-discoverability.md` / `SEO-M3-03`

---

## 12. QA & Testing Issues (`QA-001` – `QA-006`)

### `QA-001`
1. **ID:** `QA-001`
2. **Category:** `QA`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Web Frontend (`hire_grid/`) Zero Automated Tests & Missing CI Gates
7. **File Path & Line Numbers:** `hire_grid/package.json:6-11`, `.github/workflows/keep_alive.yml:1-25`
8. **Observed Evidence:** `hire_grid/package.json` defines only `dev`, `build`, `lint`, `preview`. Recursive scan found `0` `*.test.*`/`*.spec.*` files and zero test runners (`vitest`, `jest`, `playwright`). `.github/workflows/` has zero build/lint/test workflows. `npm run build` and `npm run lint` failed offline (`exit=1`, missing `node_modules`).
9. **Reproduction Steps / Static Inspection Path:** Scan `hire_grid/` for test files and inspect `package.json` + `.github/workflows/`.
10. **Expected vs. Actual Behavior:** Expected: Automated unit/component/E2E tests and CI lint+build+test gates preventing regressions. Actual: 0% web test coverage and zero automated CI verification.
11. **Impact:** Route-guard, auth, exam timer/anti-cheat, and payment UI regressions ship undetected.
12. **Root Cause:** Test tooling and CI workflows were never configured for `hire_grid`.
13. **Recommended Fix:** Install `vitest`, `@testing-library/react`, and Playwright smoke tests in `hire_grid`; cover auth guards, `api.js`, `validators.js`, `accessControl.js`, and core journeys; wire CI checks (`OPS-003`).
14. **Estimated Effort:** `M` (1-2 days)
15. **Dependencies:** `OPS-003`, `node_modules` installable
16. **Acceptance Criteria:** `npm run lint`, `npm run build`, and `npx vitest run` run in CI on every PR/push with core smoke coverage passing.
17. **Source Report / Draft ID:** `11-qa-and-testing-audit.md` / `QA-M1-01`

### `QA-002`
1. **ID:** `QA-002`
2. **Category:** `QA`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Backend `npm test` Runs DB-Mutating Scripts Without Isolation Guard
7. **File Path & Line Numbers:** `hire_grid_backend/package.json:8`, `hire_grid_backend/tests/platform_control.test.js:54-121,384-397`, `tests/e2e_platform_flow.test.js:12-112`, `tests/phase7_8_reproducible_debug.test.js:40-43,257-266`, `tests/rbac_security.test.js:14-82`, `tests/cm_rbac_platform.test.js:1-59`
8. **Observed Evidence:** `npm test` chains 5 tests directly against whichever `DATABASE_URL`/`DB_HOST` is configured. `platform_control.test.js`, `e2e_platform_flow.test.js`, and `phase7_8_reproducible_debug.test.js` `INSERT`/`DELETE` rows in `users`, `companies`, `modules`, `questions`, `plans`. `e2e_platform_flow.test.js` lacks `try/finally` cleanup; `rbac_security.test.js` never calls `pool.end()`; `platform_control.test.js:302-324` leaves `resWebLogin` unasserted and duplicates `validateAndRegisterDevice`. Only `cm_rbac_platform.test.js` is pure unit logic (passed 5/5 in isolated scratch once `connection.js` was stubbed).
9. **Reproduction Steps / Static Inspection Path:** Inspect `hire_grid_backend/package.json:8` and all 5 files in `hire_grid_backend/tests/`.
10. **Expected vs. Actual Behavior:** Expected: Pure unit suite decoupled from DB and integration suite strictly gated to `NODE_ENV=test` + ephemeral test DB with deterministic `try/finally` cleanup and `pool.end()`. Actual: `npm test` risks mutating a live DB and leaves orphaned rows/open sockets on failure.
11. **Impact:** Executing `npm test` against a staging/prod `.env` corrupts live records; CI cannot run `npm test` safely without DB isolation.
12. **Root Cause:** Ad-hoc integration scripts chained into `scripts.test` without test runner, mocks, or `NODE_ENV=test` DB guard.
13. **Recommended Fix:** Split `test:unit` (mocked DB/services) from `test:integration` (enforcing `NODE_ENV=test` + dedicated test-DB guard + `try/finally` cleanup + `pool.end()`); fix unasserted/leaking test scripts.
14. **Estimated Effort:** `M` (1 day)
15. **Dependencies:** Isolated test PostgreSQL instance for integration suite
16. **Acceptance Criteria:** `npm run test:unit` runs offline with zero DB; `npm run test:integration` aborts on non-test DBs and cleans up deterministically.
17. **Source Report / Draft ID:** `11-qa-and-testing-audit.md` / `QA-M1-02`

### `QA-003`
1. **ID:** `QA-003`
2. **Category:** `QA`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Zero Automated Coverage Across Core Revenue, Auth, Exam, Mission & Revision Flows
7. **File Path & Line Numbers:** `hire_grid_backend/tests/` (5 files), `HireGridX/test/` (5 files)
8. **Observed Evidence:** Backend tests cover only platform filtering (`web`/`app`/`both`) and basic RBAC (`401`/`403` on 6 endpoints). Zero tests cover OTP signup/login/reset, device limits end-to-end, exam `start`/`sync`/`submit`/anti-cheat/grading, placement mission leaderboard, spaced-repetition `+1/+3/+7`, payment approval/entitlements, Gemini parser, or uploads. Mobile `HireGridX/test/` lacks tests for `DioClient`, `http_repositories.dart`, Auth, Exam, and Checkout.
9. **Reproduction Steps / Static Inspection Path:** Audit coverage of all 5 backend tests and 5 mobile tests.
10. **Expected vs. Actual Behavior:** Expected: Automated regression coverage across all critical security, monetization, and exam workflows. Actual: 0% automated coverage across core business transactions.
11. **Impact:** High risk of silent security or scoring regressions in production releases.
12. **Root Cause:** Tests were added only for platform-control and mobile screen-security milestones.
13. **Recommended Fix:** Implement the prioritized QA test matrices (`QA-AUTH-01..02`, `QA-RBAC-01`, `QA-EXAM-01`, `QA-PAY-01`, `QA-MISS-01`, `QA-REV-01`, `QA-MOB-01`).
14. **Estimated Effort:** `L` (2-3 days)
15. **Dependencies:** `QA-001`, `QA-002`, `QA-004`
16. **Acceptance Criteria:** Automated unit/integration tests pass for auth, RBAC, exam grading, payment approval, missions, revision, and mobile networking.
17. **Source Report / Draft ID:** `11-qa-and-testing-audit.md` / `QA-M1-03`

### `QA-004`
1. **ID:** `QA-004`
2. **Category:** `QA`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Fragile & Unmocked Flutter Test Suite (`HireGridX/test/`)
7. **File Path & Line Numbers:** `HireGridX/test/shell_nav_test.dart:9-12`, `HireGridX/test/widget_test.dart:6-15`
8. **Observed Evidence:** `shell_nav_test.dart:11-12` uses `r.toString().contains('/splash')` instead of inspecting typed `(r as GoRoute).path` recursively. `widget_test.dart:7-14` pumps `HireGridXApp` without `SharedPreferences.setMockInitialValues({})` or provider overrides for `tokenStorageProvider`/`realtimeServiceProvider`. Flutter SDK is absent locally, leaving all 5 tests `NOT VERIFIED`.
9. **Reproduction Steps / Static Inspection Path:** Read `shell_nav_test.dart:1-14` and `widget_test.dart:1-16`; verify `Get-Command flutter` missing.
10. **Expected vs. Actual Behavior:** Expected: Deterministic widget/router tests independent of `toString()` formatting or platform plugins, verified by `flutter test`. Actual: Fragile string check, unmocked app boot test, and unexecuted suite (`NOT VERIFIED`).
11. **Impact:** Flaky or failing `flutter test` runs in CI.
12. **Root Cause:** Default `widget_test.dart` and quick router smoke check written without Riverpod/plugin mocks.
13. **Recommended Fix:** Inspect typed `GoRoute.path` values recursively in `shell_nav_test.dart`, mock `SharedPreferences` and storage/realtime providers in `widget_test.dart`, and execute `flutter analyze && flutter test` in CI.
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** Flutter SDK
16. **Acceptance Criteria:** `flutter analyze` outputs 0 errors/warnings and all `HireGridX/test/*.dart` tests pass deterministically.
17. **Source Report / Draft ID:** `11-qa-and-testing-audit.md` / `QA-M1-04`

### `QA-005`
1. **ID:** `QA-005`
2. **Category:** `QA`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Load Testing Script (`scripts/load-test/k6-load-test.js`)
7. **File Path & Line Numbers:** `hire_grid_backend/scripts/load-test/k6-load-test.js:1-87`, `hire_grid_backend/package.json:12`
8. **Observed Evidence:** `node --check scripts/load-test/k6-load-test.js` fails (`exit=1`, `SyntaxError: Cannot use import statement outside a module`) because `package.json` sets `"type": "commonjs"`. Additionally, `k6-load-test.js` hardcodes `'student_test@example.com'`, `'password123'`, `'sample_module_id'`, omits `x-platform`, and omits `/attempts/start`, `/sync`, `/submit`, and `/realtime/stream`.
9. **Reproduction Steps / Static Inspection Path:** Run `node --check HireGrid_WebVersion/hire_grid_backend/scripts/load-test/k6-load-test.js` and read lines `1-87`.
10. **Expected vs. Actual Behavior:** Expected: Parameterized `k6` script exercising realistic login, `x-platform`, exam attempts, and SSE load. Actual: Hardcoded placeholder fixtures, omitted exam/SSE flows, and CJS syntax check failure.
11. **Impact:** Cannot benchmark `200–300` VU exam/SSE concurrency accurately without script updates.
12. **Root Cause:** Template load test written with placeholders before exam/SSE routes stabilized.
13. **Recommended Fix:** Parameterize credentials/module IDs via `__ENV`, add `x-platform: web`, cover `/attempts/*` + `/realtime/stream`, and run `k6` against staging.
14. **Estimated Effort:** `S` (2 hours)
15. **Dependencies:** `k6` CLI + isolated staging DB/server
16. **Acceptance Criteria:** `k6` runs `50–300` VUs across auth, modules, exams, and SSE with measured `p95` and error rate.
17. **Source Report / Draft ID:** `11-qa-and-testing-audit.md` / `QA-M1-05`

### `QA-006`
1. **ID:** `QA-006`
2. **Category:** `QA`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Unguarded Destructive & Legacy Scripts in `hire_grid_backend/scripts/`
7. **File Path & Line Numbers:** `hire_grid_backend/scripts/drop_useless_tables.js:1-20`, `scripts/run_deep_verification.js:1-50`, `scripts/test_modular_backend.js:1-30`
8. **Observed Evidence:** `scripts/` mixes 15 ad-hoc scripts including `drop_useless_tables.js` (executes `DROP TABLE` with zero CLI confirmation or `NODE_ENV` guard) and verification scripts invoking `initDb()` or legacy `config/db.js`.
9. **Reproduction Steps / Static Inspection Path:** Inspect `hire_grid_backend/scripts/` files.
10. **Expected vs. Actual Behavior:** Expected: Destructive scripts gated by explicit `--confirm` + non-production env checks, separated from test harnesses. Actual: Unguarded `DROP TABLE` and `initDb()` scripts in `scripts/`.
11. **Impact:** Accidental execution against a non-local `.env` drops tables or modifies schema/seed state.
12. **Root Cause:** One-off migration/debug scripts left in `scripts/` without operational safety guards.
13. **Recommended Fix:** Remove obsolete `drop_useless_tables.js`/`test_*.js` or gate destructive actions behind `--confirm` + `NODE_ENV !== "production"` checks.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** None
16. **Acceptance Criteria:** Zero unguarded destructive DDL scripts exist in `scripts/`.
17. **Source Report / Draft ID:** `11-qa-and-testing-audit.md` / `QA-M1-06`

---

## 13. DevOps, Deployment & Operations Issues (`OPS-001` – `OPS-006`)

### `OPS-001`
1. **ID:** `OPS-001`
2. **Category:** `OPS`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Incomplete Environment Variable Documentation (`.env.example` & `hire_grid`)
7. **File Path & Line Numbers:** `hire_grid_backend/.env.example:1-16`, `hire_grid_backend/src/config/env.js:1-28`, `hire_grid_backend/src/middlewares/platform.middleware.js:52`, `hire_grid/` (missing `.env.example`)
8. **Observed Evidence:** `hire_grid_backend/.env.example` omits 9 active backend env vars (`APP_API_KEY`, `FRONTEND_URL`, `GEMINI_API_KEY`, `STORAGE_PROVIDER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`), and `APP_API_KEY` is also absent from `src/config/env.js`. `hire_grid/` has no `.env.example` documenting `VITE_API_URL`.
9. **Reproduction Steps / Static Inspection Path:** Diff variable names in `hire_grid_backend/.env.example` against `src/config/env.js` and `platform.middleware.js:52`.
10. **Expected vs. Actual Behavior:** Expected: Complete `.env.example` templates in both `hire_grid_backend/` and `hire_grid/` with zero live secrets. Actual: 9 backend variables and `VITE_API_URL` are undocumented in templates.
11. **Impact:** Failed/misconfigured deployments (broken Gemini parser, R2 storage, CORS, or mobile `APP_API_KEY` trust).
12. **Root Cause:** Features added new `process.env` reads without updating `.env.example` or `config/env.js`.
13. **Recommended Fix:** Centralize `APP_API_KEY` in `src/config/env.js`, update `hire_grid_backend/.env.example` with all 22 variable names (empty/placeholder values), and add `hire_grid/.env.example` (`VITE_API_URL`).
14. **Estimated Effort:** `S` (30 mins)
15. **Dependencies:** Coordinate with `SEC-003`
16. **Acceptance Criteria:** Every `process.env.*` / `import.meta.env.*` variable is documented in `.env.example` and validated at startup.
17. **Source Report / Draft ID:** `12-devops-deployment-and-ops.md` / `OPS-M2-01`

### `OPS-002`
1. **ID:** `OPS-002`
2. **Category:** `OPS`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** GitHub Actions Keep-Alive Workflow URL Mismatch & Silent Failure
7. **File Path & Line Numbers:** `.github/workflows/keep_alive.yml:15-21`, `hire_grid/src/lib/api.js:2`, `HireGridX/lib/core/network/api_config.dart:8`
8. **Observed Evidence:** `keep_alive.yml:15` falls back to `https://hiregrid-backend.onrender.com` if `secrets.BACKEND_URL` is unset, mismatching both clients' production fallback `https://hiregrid-webversion.onrender.com`. Lines `19-21` log non-200 status without failing the workflow (`exit 0`).
9. **Reproduction Steps / Static Inspection Path:** Compare `.github/workflows/keep_alive.yml:15-21` against `api.js:2` and `api_config.dart:8`.
10. **Expected vs. Actual Behavior:** Expected: Workflow requires `BACKEND_URL` (pointing to active production backend) and fails/alerts on non-200 responses. Actual: Fallback pings wrong service name and exits `0` on errors.
11. **Impact:** Silent keep-alive failure or pinging a non-existent Render app.
12. **Root Cause:** Outdated fallback URL in workflow and missing `exit 1` on unhealthy HTTP status.
13. **Recommended Fix:** Require `secrets.BACKEND_URL` / `vars.BACKEND_URL` without hardcoded fallback (or align canonical URL) and exit non-zero when `/health` fails.
14. **Estimated Effort:** `S` (15 mins)
15. **Dependencies:** None
16. **Acceptance Criteria:** `keep_alive.yml` targets verified production backend URL and fails workflow on non-200 responses.
17. **Source Report / Draft ID:** `12-devops-deployment-and-ops.md` (`OPS-M2-02`); `18-security-audit.md` (`SEC-M5-20` workflow part)

### `OPS-003`
1. **ID:** `OPS-003`
2. **Category:** `OPS`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Missing CI/CD Build, Lint, Test & Security Scan Workflows
7. **File Path & Line Numbers:** `.github/workflows/` (only `keep_alive.yml`), `hire_grid_backend/package.json` (no `engines` or `lint` script)
8. **Observed Evidence:** No GitHub Actions workflow runs `hire_grid` (`npm run lint`, `npm run build`, tests), `hire_grid_backend` (syntax, unit/integration tests, `npm audit`), or `HireGridX` (`flutter analyze`, `flutter test`). Also zero Render/container IaC (`render.yaml`/`Dockerfile`).
9. **Reproduction Steps / Static Inspection Path:** Inspect `.github/workflows/` and root/subproject configs.
10. **Expected vs. Actual Behavior:** Expected: Automated CI checks on PRs/pushes blocking broken builds, lint failures, failing tests, and high CVEs. Actual: Only a 14-min keep-alive cron exists.
11. **Impact:** Broken builds, lint errors, and vulnerable dependencies reach deployment undetected.
12. **Root Cause:** CI quality pipeline never set up.
13. **Recommended Fix:** Add `.github/workflows/ci.yml` with jobs for Web (`oxlint`, `vite build`, Vitest, `npm audit`), Backend (`node --check`, `test:unit`, `test:integration`, `npm audit`), and Mobile (`flutter analyze`, `flutter test`), plus `engines.node` in `package.json`.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** `QA-001`, `QA-002`, `QA-004`
16. **Acceptance Criteria:** Every push/PR runs Web, Backend, and Mobile CI gates and blocks merge on failures.
17. **Source Report / Draft ID:** `12-devops-deployment-and-ops.md` / `OPS-M2-03`

### `OPS-004`
1. **ID:** `OPS-004`
2. **Category:** `OPS`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Ephemeral Local Upload Storage on Render (`STORAGE_PROVIDER=local`)
7. **File Path & Line Numbers:** `hire_grid_backend/src/config/env.js:21-27`, `hire_grid_backend/src/services/storage.service.js:9-33`, `hire_grid_backend/src/app.js:58`
8. **Observed Evidence:** `STORAGE_PROVIDER` defaults to `"local"`, writing uploaded question images and payment proofs to `hire_grid_backend/public/uploads` on Render's ephemeral filesystem.
9. **Reproduction Steps / Static Inspection Path:** Inspect `env.js:21` and `storage.service.js:9-33`.
10. **Expected vs. Actual Behavior:** Expected: Persistent object storage (Cloudflare R2 / S3) required in production. Actual: Redeploys and container restarts permanently delete all uploaded files.
11. **Impact:** Permanent loss of uploaded question diagrams and payment proof screenshots on Render redeploys.
12. **Root Cause:** `"local"` fallback left as default even when `NODE_ENV === "production"`.
13. **Recommended Fix:** Require `STORAGE_PROVIDER=s3` (Cloudflare R2) with valid `R2_*` credentials in production startup checks (`OPS-001`), keeping `"local"` strictly for local dev.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** `OPS-001`, `SEC-011`
16. **Acceptance Criteria:** Production refuses local ephemeral disk fallback; uploads persist across Render restarts in R2.
17. **Source Report / Draft ID:** `12-devops-deployment-and-ops.md` / `OPS-M2-05`

### `OPS-005`
1. **ID:** `OPS-005`
2. **Category:** `OPS`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Backup/Restore Automation & Migration Rollback Gaps (`backup.sh`, `migrations/`)
7. **File Path & Line Numbers:** `hire_grid_backend/scripts/backup.sh:1-48`, `hire_grid_backend/migrations/rollback_v9_platform_control.sql:10-42`
8. **Observed Evidence:** `backup.sh` creates manual unencrypted `.dump` files in `${HOME}/hiregrid_backups` with no schedule, no off-site S3/R2 upload, no retention rotation, no restore verification script, and accepts `DATABASE_URL` via `$1` CLI arg (exposing credentials in `ps`). Migrations `v1`–`v7` and `v10`–`v12` have no rollback SQL, while `rollback_v9` overwrites all rows in 8 tables to `'both'`.
9. **Reproduction Steps / Static Inspection Path:** Read `scripts/backup.sh:1-48` and `migrations/rollback_v9_platform_control.sql:10-42`.
10. **Expected vs. Actual Behavior:** Expected: Automated encrypted off-site backups via env var, retention policy, tested restore procedure, and safe reversible migrations. Actual: Manual ephemeral local dumps, CLI arg credential exposure, untested restore, and destructive `v9` rollback.
11. **Impact:** Risk of unrecoverable data loss and destructive rollback side effects.
12. **Root Cause:** Ad-hoc manual backup script and partial rollback coverage.
13. **Recommended Fix:** Enable Neon PITR/snapshots + scheduled GitHub Actions/cron encrypted off-site backup to R2/S3 reading `DATABASE_URL` strictly from env, add a staging restore-verification runbook, and rewrite `rollback_v9` to snapshot/preserve prior platform values.
14. **Estimated Effort:** `M` (4 hours)
15. **Dependencies:** `DATA-003`
16. **Acceptance Criteria:** Automated off-site backups run without CLI credential args, and restore verification passes on staging.
17. **Source Report / Draft ID:** `12-devops-deployment-and-ops.md` (`OPS-M2-04`); `07-database-and-data-integrity.md` (`DATA-M4-05`, `DATA-M4-06`, `OPS-M4-01`)

### `OPS-006`
1. **ID:** `OPS-006`
2. **Category:** `OPS`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Process Lifecycle, Observability, Neon Compute Exhaustion & Unsigned/Unminified Mobile Release Build
7. **File Path & Line Numbers:** `hire_grid_backend/src/server.js:28-54`, `hire_grid_backend/src/services/scheduler.service.js:70-95`, `HireGridX/android/app/build.gradle.kts:47-63`
8. **Observed Evidence:** `server.js:48-50` logs `uncaughtException` without exiting (leaving Node in undefined state), and `SIGTERM`/`SIGINT` shutdown does not close active SSE sockets (`connectedClients`) or set a force-exit timeout. `scheduler.service.js` queries Neon every 5 minutes 24/7, preventing Neon compute auto-suspend and risking free-tier compute exhaustion; backend lacks structured logging/APM. Mobile `build.gradle.kts:47-63` sets `isMinifyEnabled = false` and falls back to debug signing when `key.properties` is absent.
9. **Reproduction Steps / Static Inspection Path:** Inspect `server.js:28-54`, `scheduler.service.js:70-95`, `build.gradle.kts:47-63`.
10. **Expected vs. Actual Behavior:** Expected: Clean shutdown draining SSE, fail-exit on `uncaughtException`, structured JSON logging, Neon-aware scheduling, and properly signed/minified release APK. Actual: Unsafe `uncaughtException` continuation, hanging SSE shutdowns, 24/7 Neon DB wakeups, and debug-signed unminified release fallback.
11. **Impact:** Hung process states/restarts, unexpected Neon billing/quota exhaustion, weak observability, and insecure/bloated APK builds.
12. **Root Cause:** Minimal server lifecycle handlers, 5-minute DB polling scheduler, and starter Gradle config.
13. **Recommended Fix:** Close SSE connections cleanly + add shutdown grace timer + exit non-zero on `uncaughtException`; adopt structured logger (`pino`); move leaderboard/revision cron to targeted schedules or external trigger; require release keystore and enable `isMinifyEnabled = true` in `build.gradle.kts`.
14. **Estimated Effort:** `M` (4-6 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** `SIGTERM` drains cleanly; `uncaughtException` exits cleanly; release Gradle build requires keystore + minification; scheduler respects Neon compute budget.
17. **Source Report / Draft ID:** `12-devops-deployment-and-ops.md` (`OPS-M2-06` + §1.3, §2.2, §7)

---

## 14. Documentation Issues (`DOC-001` – `DOC-002`)

### `DOC-001`
1. **ID:** `DOC-001`
2. **Category:** `DOC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Root `README.md` & `hire_grid/README.md` Stale Paths, Broken Links & Wrong Env Name
7. **File Path & Line Numbers:** `HireGrid_WebVersion/README.md:45,83-105,191`, `hire_grid/README.md:1-16`
8. **Observed Evidence:** Root `README.md:45` links to missing `KEEP_ALIVE.md`; lines `83-105` list outdated paths (`frontend/`, `backend/`, `server.js`) instead of `hire_grid/`, `hire_grid_backend/`, `HireGridX/`, `src/server.js`; line `191` cites `EMAIL_PASSWORD` instead of `EMAIL_PASS`. `hire_grid/README.md` is still the stock Vite React template.
9. **Reproduction Steps / Static Inspection Path:** Read `README.md:45,83-105,191` and `hire_grid/README.md`.
10. **Expected vs. Actual Behavior:** Expected: Accurate repository map, working doc links, and exact env variable names. Actual: Broken `KEEP_ALIVE.md` link, wrong folder paths, and wrong SMTP env name.
11. **Impact:** Onboarding confusion and misconfigured local setups for new contributors.
12. **Root Cause:** Documentation not updated after repo reorganization and modular refactor.
13. **Recommended Fix:** Update root `README.md` paths/env names, remove or create `KEEP_ALIVE.md`, and customize `hire_grid/README.md`.
14. **Estimated Effort:** `S` (1 hour)
15. **Dependencies:** `OPS-001`
16. **Acceptance Criteria:** Every path, link, script, and env var name in `README.md` matches the codebase.
17. **Source Report / Draft ID:** `12-devops-deployment-and-ops.md` / `DOC-M2-01`

### `DOC-002`
1. **ID:** `DOC-002`
2. **Category:** `DOC`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Mobile Planning Docs (`APP_GAP_MATRIX.md`, `WEB_FEATURE_MAP.md`, `HireGridX/README.md`) Contradict Code Reality
7. **File Path & Line Numbers:** `HireGridX/APP_GAP_MATRIX.md`, `HireGridX/WEB_FEATURE_MAP.md`, `HireGridX/README.md`
8. **Observed Evidence:** `APP_GAP_MATRIX.md` claims full payment proof flow and plan entitlements exist on mobile, contradicting hardcoded `₹199`/`1499` and `403` history (`FUNC-001`). `WEB_FEATURE_MAP.md` claims real dashboard stats/empty states (`PROD-001`) and claims mobile stays dark-only, whereas `app_providers.dart:28` defaults to `ThemeMode.light` with theme toggles across screens. `HireGridX/README.md` lists unrouted `OtpVerifyScreen` and missing `/devices` screen.
9. **Reproduction Steps / Static Inspection Path:** Cross-check claims in `APP_GAP_MATRIX.md`, `WEB_FEATURE_MAP.md`, and `HireGridX/README.md` against actual Dart/JSX implementations.
10. **Expected vs. Actual Behavior:** Expected: Feature parity and architecture docs reflect implemented behavior accurately. Actual: Docs overstate completeness and contradict theme/payment code.
11. **Impact:** Stakeholders and developers overestimate mobile/web production readiness.
12. **Root Cause:** Parity docs written as aspirational/milestone snapshots and not reconciled after code changes.
13. **Recommended Fix:** Reconcile `APP_GAP_MATRIX.md`, `WEB_FEATURE_MAP.md`, and `HireGridX/README.md` once Phase 1–5 fixes land (or annotate current gaps accurately).
14. **Estimated Effort:** `S` (1-2 hours)
15. **Dependencies:** `FUNC-001`, `FUNC-003`, `PROD-001`
16. **Acceptance Criteria:** Zero contradictions between `HireGridX/*.md` docs and actual routes/widgets/APIs.
17. **Source Report / Draft ID:** `13-product-and-ux-completeness.md` / `DOC-M2-02`

---

## 15. Product & Completeness Issues (`PROD-001` – `PROD-004`)

### `PROD-001`
1. **ID:** `PROD-001`
2. **Category:** `PROD`
3. **Priority:** `P0`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Hardcoded Mock Telemetry, Fake Ranks & Fabricated Analytics Across Student, CM & Admin Dashboards + No-Op Maintenance
7. **File Path & Line Numbers:** `hire_grid/src/components/student/StudentDashboardView.jsx:33-125,245-535`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:99,197-266,531-648`, `hire_grid/src/components/admin/AdminOverviewTab.jsx:187-237,306,324`, `hire_grid/src/components/admin/AdminSystemHealthTab.jsx:88-115,200-272`, `hire_grid/src/components/admin/AdminMaintenanceTab.jsx:113-227`
8. **Observed Evidence:** (1) `StudentDashboardView` displays hardcoded `todayGoals`, CS-only `subjects` (`DSA 75%`, `OS 40%`), non-zero fallbacks (`testsTaken ?? 3`, `xp || 10`, `"#342"`), fake `"Infosys Hiring Challenge"`, fake leaderboard (`Ananya Patel 98.5%`), fake `"Valid till 30 Sep 2026"`, and fake announcements while ignoring passed `placementMissions`/`leaderboard` props. (2) `ContentManagerDashboard` hardcodes `questionsCount = 11932`, static bar chart data, static `recentActivity`, and a fake `"All Platforms"` pill. (3) `AdminOverviewTab` synthesizes `userGrowthData` as fixed ratios of `totalStudents` and hardcodes `+12%`/`+8%`. (4) `AdminSystemHealthTab` hardcodes `781` participants, mock students (`"Ishan Mansuri"`), and dead `"Review"`/`"Inspect"`/`"Open"` buttons. (5) `AdminMaintenanceTab` displays fake MB/record counts (`15000`, `2400`) and executes zero backend cleanup for 10 of 14 checkboxes while querying dropped `scores`/`gateScores`.
9. **Reproduction Steps / Static Inspection Path:** Inspect data sources and click handlers in all 5 dashboard components.
10. **Expected vs. Actual Behavior:** Expected: Authentic DB-derived KPIs, charts, activities, and functional controls (with honest empty states when zero). Actual: Fabricated placeholder data presented as live student/operator telemetry and no-op maintenance actions.
11. **Impact:** Destroys product trust—students see fake scores/ranks/expiry dates and admins make operational decisions on fabricated analytics.
12. **Root Cause:** UI prototype placeholder arrays and fallback literals left active in production components.
13. **Recommended Fix:** Bind `StudentDashboardView`, `ContentManagerDashboard`, `AdminOverviewTab`, and `AdminSystemHealthTab` strictly to real backend aggregations/props (showing `0`/`--` and clean empty states when empty), wire action buttons, and remove unimplemented checkboxes or back `AdminMaintenanceTab` with real API endpoints.
14. **Estimated Effort:** `XL` (2-3 days)
15. **Dependencies:** Backend analytics/maintenance endpoints where needed
16. **Acceptance Criteria:** Zero hardcoded fake metrics, mock students, fake leaderboards, fake plan expiries, or no-op maintenance toggles remain in Web consoles.
17. **Source Report / Draft ID:** `01-architecture-and-inventory.md` (`ARCH-M2-08`); `02-ui-ux-visual-audit.md` (`UX-M3-01`, `UX-M3-02`); `04-functional-and-user-journeys.md` (`FUNC-M4-11`); `13-product-and-ux-completeness.md` (`PROD-M2-03`)

### `PROD-002`
1. **ID:** `PROD-002`
2. **Category:** `PROD`
3. **Priority:** `P1`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Mobile App (`HireGridX`) Fails to Render Question Diagrams (`svg_code`)
7. **File Path & Line Numbers:** `HireGridX/pubspec.yaml:16`, `HireGridX/lib/` (0 occurrences of `svgCode`/`flutter_svg`), `hire_grid_backend/src/modules/parser/parser.service.js:108`
8. **Observed Evidence:** Backend Gemini parser and `questions` table store inline SVG diagrams in `svg_code` (rendered on Web via `SvgDiagram.jsx`), and `HireGridX/pubspec.yaml:16` includes `flutter_svg: ^2.0.10+1`, yet `HireGridX/lib/` has zero references to `svgCode` or `flutter_svg` in `QuestionModel`, `ExamScreen`, or `ExamResultScreen`.
9. **Reproduction Steps / Static Inspection Path:** Search `HireGridX/lib/` for `svgCode`/`svg_code`/`flutter_svg`.
10. **Expected vs. Actual Behavior:** Expected: Diagram-based aptitude/technical questions render their SVG diagram cleanly on Mobile. Actual: `svg_code` is ignored completely, leaving mobile examinees without the diagram required to answer.
11. **Impact:** Mobile students cannot solve diagram-dependent technical or circuit questions.
12. **Root Cause:** `QuestionModel` and exam widgets never wired `svg_code` rendering despite declaring `flutter_svg`.
13. **Recommended Fix:** Map `svg_code` onto `QuestionModel` and render sanitized SVG safely via `SvgPicture.string` in `ExamScreen` and `ExamResultScreen`.
14. **Estimated Effort:** `M` (3-4 hours)
15. **Dependencies:** Flutter SDK to test
16. **Acceptance Criteria:** Questions with `svg_code` display crisp diagrams in Mobile exam and review screens.
17. **Source Report / Draft ID:** `01-architecture-and-inventory.md` (`ARCH-M2-06` svg_code gap); `13-product-and-ux-completeness.md` (§5)

### `PROD-003`
1. **ID:** `PROD-003`
2. **Category:** `PROD`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Dead Mobile Settings/Support Controls, Default-Checked T&C & Unmounted `AdminPremiumAnalyticsTab`
7. **File Path & Line Numbers:** `HireGridX/lib/features/settings/settings_screen.dart:61-139`, `HireGridX/lib/features/support/help_support_screen.dart:39-48`, `HireGridX/lib/features/auth/signup_screen.dart:268-277`, `hire_grid/src/components/admin/AdminPremiumAnalyticsTab.jsx`
8. **Observed Evidence:** On Mobile, `SettingsScreen` Email Notifications, Screenshot Blocker, and App Lock switches update local widget state only (zero persistence/enforcement), Theme tile hardcodes `'Light'`, and Language tile `onTap: () {}` is empty. `HelpSupportScreen` `"Student Guide"` has `onTap: () {}` and `"Contact Us"` shows a fake clipboard toast without calling `Clipboard.setData`. `SignUpScreen` defaults `_agreedToTerms = true` with no T&C/Privacy viewer. On Web, `AdminPremiumAnalyticsTab` exists but is never mounted in `AdminDashboard`.
9. **Reproduction Steps / Static Inspection Path:** Inspect listed mobile screens and `AdminDashboard.jsx`.
10. **Expected vs. Actual Behavior:** Expected: Settings toggles persist/apply, Support actions work, T&C starts unchecked with readable policy modals, and Premium Analytics is either wired or removed. Actual: Dead toggles, fake clipboard copy, pre-checked unlinked T&C, and unmounted analytics component.
11. **Impact:** Erodes mobile polish and user trust in privacy/security toggles.
12. **Root Cause:** UI-first scaffolding left unwired prior to release.
13. **Recommended Fix:** Persist `SettingsScreen` toggles (`SharedPreferences` + `ScreenSecurityService`) and reflect live `themeModeProvider`; wire `Clipboard.setData` & Student Guide dialog in `HelpSupportScreen`; default `_agreedToTerms = false` with policy dialogs; mount or remove `AdminPremiumAnalyticsTab`.
14. **Estimated Effort:** `M` (4 hours)
15. **Dependencies:** None
16. **Acceptance Criteria:** Every visible toggle/button in Settings and Support performs a real action; T&C links open readable text; no orphaned analytics tab remains.
17. **Source Report / Draft ID:** `13-product-and-ux-completeness.md` (§2, §5); `01-architecture-and-inventory.md` (`ARCH-M2-07` analytics tab)

### `PROD-004`
1. **ID:** `PROD-004`
2. **Category:** `PROD`
3. **Priority:** `P2`
4. **Confidence:** `Confirmed`
5. **Status:** `Open`
6. **Affected Page / Feature:** Missing Dedicated 404 Screen & Public Legal/Support Routes (Web & Mobile)
7. **File Path & Line Numbers:** `hire_grid/src/App.jsx:164`, `HireGridX/lib/core/router/app_router.dart`
8. **Observed Evidence:** Web `App.jsx:164` silently redirects `*` to `/` (`StudentAuth` or dashboard) with no 404 screen and exposes zero `/terms`, `/privacy`, or `/help` public routes. Mobile `app_router.dart` configures no `GoRouter` `errorBuilder` fallback screen.
9. **Reproduction Steps / Static Inspection Path:** Inspect `App.jsx:164` and `app_router.dart`.
10. **Expected vs. Actual Behavior:** Expected: Informative 404 pages on Web and Mobile plus accessible Terms/Privacy/Support pages on Web. Actual: Silent root redirects on Web and default GoRouter error page on Mobile.
11. **Impact:** Confusing navigation on mistyped URLs/deep-links and missing public compliance pages before launch.
12. **Root Cause:** Catch-all redirect used as shortcut instead of 404/legal views.
13. **Recommended Fix:** Add `<NotFound />` (`noindex` per `SEO-002`), `/terms`, `/privacy`, and `/support` routes in `App.jsx`, and configure `errorBuilder` in `app_router.dart`.
14. **Estimated Effort:** `S` (2 hours)
15. **Dependencies:** `SEO-002`
16. **Acceptance Criteria:** Unknown routes show clean 404 UI with Back/Home actions on both Web and Mobile; `/terms` and `/privacy` render accessible content.
17. **Source Report / Draft ID:** `12-devops-deployment-and-ops.md` (§8); `13-product-and-ux-completeness.md` (§5)

---

## 16. Complete `Draft ID -> Canonical ID` Traceability Table (M1–M5)

Every draft ID authored across all 5 milestone fragments (`m1_fragment`–`m5_fragment`) and all 14 domain reports (`01`–`13`, `18`) is accounted for below (138 total draft IDs mapped cleanly to the 100 canonical issues with zero drops).

| Draft ID | Source Report / Fragment | Canonical ID(s) | Merge / Deduplication Note |
|---|---|---|---|
| `PERF-M1-01` | `08` / M1 | `SEC-004`, `PERF-001` | Security bypass in `SEC-004`; unbounded Map & cache sync in `PERF-001` |
| `PERF-M1-02` | `08` / M1 | `PERF-002`, `DATA-006` | Queries/CTEs in `PERF-002`; composite mapping index in `DATA-006` |
| `PERF-M1-03` | `08` / M1 | `PERF-004` | Direct 1:1 mapping |
| `PERF-M1-04` | `08` / M1 | `PERF-003` | Direct 1:1 mapping |
| `PERF-M1-05` | `08` / M1 | `PERF-005`, `SEC-020` | Oversized logo in `PERF-005`; unused `@google/genai` in `SEC-020` |
| `PERF-M1-06` | `08` / M1 | `PERF-006`, `FUNC-011` | Polling/`answers` churn in `PERF-006`; broken cache invalidation in `FUNC-011` |
| `PERF-M1-07` | `08` / M1 | `PERF-007` | Merged with mobile perf into `PERF-007` |
| `PERF-M1-08` | `08` / M1 | `PERF-007` | Merged with backend timeout budget into `PERF-007` |
| `QA-M1-01` | `11` / M1 | `QA-001` | Direct 1:1 mapping |
| `QA-M1-02` | `11` / M1 | `QA-002` | Direct 1:1 mapping |
| `QA-M1-03` | `11` / M1 | `QA-003` | Direct 1:1 mapping |
| `QA-M1-04` | `11` / M1 | `QA-004` | Direct 1:1 mapping |
| `QA-M1-05` | `11` / M1 | `QA-005` | Direct 1:1 mapping |
| `QA-M1-06` | `11` / M1 | `QA-006` | Direct 1:1 mapping |
| `ARCH-M2-01` | `01` / M2 | `ARCH-001` | Merged with `BE-M4-01`, `ARCH-M4-01` |
| `ARCH-M2-02` | `01` / M2 | `SEC-002` | Merged with `SEC-M5-02` |
| `ARCH-M2-03` | `01` / M2 | `FUNC-003` | Merged with `FUNC-M4-02`, `UX-M3-03`, `PROD-M2-04` |
| `ARCH-M2-04` | `01` / M2 | `ARCH-004`, `SEC-020` | REST shim in `ARCH-004`; committed Firebase config in `SEC-020` |
| `ARCH-M2-05` | `01` / M2 | `ARCH-005` | Direct mapping |
| `ARCH-M2-06` | `01`, `13` / M2 | `PROD-002`, `ARCH-005`, `SEC-020` | Mobile SVG gap in `PROD-002`; unused packages in `ARCH-005`/`SEC-020` |
| `ARCH-M2-07` | `01` / M2 | `ARCH-003`, `PROD-003` | Dead stubs/routes in `ARCH-003`; unmounted analytics tab in `PROD-003` |
| `ARCH-M2-08` | `01`, `13` / M2 | `PROD-001` | Merged across M2/M3/M4 mock-telemetry findings |
| `OPS-M2-01` | `12` / M2 | `OPS-001`, `SEC-003` | Env docs in `OPS-001`; unsafe fallback defaults in `SEC-003` |
| `OPS-M2-02` | `12` / M2 | `OPS-002` | Merged with `SEC-M5-20` workflow URL check |
| `OPS-M2-03` | `12` / M2 | `OPS-003` | Direct 1:1 mapping |
| `OPS-M2-04` | `12` / M2 | `OPS-005`, `DATA-003` | Backups/rollbacks in `OPS-005`; `init.js` migration drift in `DATA-003` |
| `OPS-M2-05` | `12` / M2 | `OPS-004` | Direct 1:1 mapping |
| `OPS-M2-06` | `12` / M2 | `OPS-006`, `SEC-014` | Process/observability/Neon in `OPS-006`; OTP stdout logging in `SEC-014` |
| `DOC-M2-01` | `12` / M2 | `DOC-001` | Direct 1:1 mapping |
| `DOC-M2-02` | `13` / M2 | `DOC-002` | Direct 1:1 mapping |
| `PROD-M2-01` | `13` / M2 | `FUNC-001` | Merged with `FUNC-M4-05` |
| `PROD-M2-02` | `13` / M2 | `FUNC-004`, `UX-003` | Branch persistence in `FUNC-004`; mismatched signup dropdowns in `UX-003` |
| `PROD-M2-03` | `13` / M2 | `PROD-001` | Merged into `PROD-001` |
| `PROD-M2-04` | `13` / M2 | `FUNC-003` | Merged into `FUNC-003` |
| `UI-M3-01` | `02`, `05` / M3 | `UI-001` | Direct 1:1 mapping |
| `UI-M3-02` | `02`, `05` / M3 | `UI-004` | Direct 1:1 mapping |
| `UI-M3-03` | `02` / M3 | `UI-005` | Direct 1:1 mapping |
| `UI-M3-04` | `02` / M3 | `UI-006` | Direct 1:1 mapping |
| `UI-M3-05` | `02` / M3 | `UI-002` | Direct 1:1 mapping |
| `UI-M3-06` | `02` / M3 | `UI-003` | Direct 1:1 mapping |
| `UI-M3-07` | `02` / M3 | `UI-008` | Direct 1:1 mapping |
| `UI-M3-08` | `02` / M3 | `UI-007` | Merged with misaligned `AdminRevisionModulesTab` columns |
| `UX-M3-01` | `02` / M3 | `PROD-001` | Merged with `ARCH-M2-08`, `FUNC-M4-11` |
| `UX-M3-02` | `02` / M3 | `PROD-001` | Merged with `ARCH-M2-08`, `FUNC-M4-11` |
| `UX-M3-03` | `02` / M3 | `FUNC-003`, `UX-003` | Forgot password in `FUNC-003`; hardcoded branches & `/admin` link in `UX-003` |
| `UX-M3-04` | `02` / M3 | `FUNC-006` | Merged with Placement Missions workflow (`FUNC-M4-08`) |
| `UX-M3-05` | `02` / M3 | `UX-001` | Direct 1:1 mapping |
| `UX-M3-06` | `02` / M3 | `UX-002` | Merged with `FUNC-M4-11` / `FUNC-M4-16` sidebar findings |
| `UX-M3-07` | `02` / M3 | `UX-004` | Direct 1:1 mapping |
| `UX-M3-08` | `02` / M3 | `UX-005` | Direct 1:1 mapping |
| `RESP-M3-01` | `03`, `09` / M3 | `RESP-001` | Direct 1:1 mapping |
| `RESP-M3-02` | `03`, `09` / M3 | `RESP-002` | Direct 1:1 mapping |
| `RESP-M3-03` | `03` / M3 | `RESP-003` | Direct 1:1 mapping |
| `RESP-M3-04` | `03` / M3 | `RESP-004` | Direct 1:1 mapping |
| `RESP-M3-05` | `03` / M3 | `RESP-005` | Direct 1:1 mapping |
| `RESP-M3-06` | `03` / M3 | `RESP-006` | Direct 1:1 mapping |
| `RESP-M3-07` | `03` / M3 | `RESP-007` | Direct 1:1 mapping |
| `A11Y-M3-01` | `09` / M3 | `A11Y-001` | Direct 1:1 mapping |
| `A11Y-M3-02` | `09` / M3 | `A11Y-002` | Direct 1:1 mapping |
| `A11Y-M3-03` | `09` / M3 | `A11Y-003` | Direct 1:1 mapping |
| `A11Y-M3-04` | `09` / M3 | `A11Y-004` | Direct 1:1 mapping |
| `A11Y-M3-05` | `09` / M3 | `A11Y-005` | Direct 1:1 mapping |
| `A11Y-M3-06` | `09` / M3 | `A11Y-006` | Direct 1:1 mapping |
| `A11Y-M3-07` | `09` / M3 | `A11Y-007` | Direct 1:1 mapping |
| `A11Y-M3-08` | `09` / M3 | `A11Y-008` | Direct 1:1 mapping |
| `SEO-M3-01` | `10` / M3 | `SEO-001` | Direct 1:1 mapping |
| `SEO-M3-02` | `10` / M3 | `SEO-002` | Direct 1:1 mapping |
| `SEO-M3-03` | `10` / M3 | `SEO-003` | Direct 1:1 mapping (cross-linked `UX-003`) |
| `FE-M3-01` | `05` / M3 | `FUNC-010` | Direct mapping (normalized to `FUNC`) |
| `FE-M3-02` | `05` / M3 | `FUNC-010`, `FUNC-006` | `useDataFetch` in `FUNC-010`; mission heartbeat in `FUNC-006` |
| `FE-M3-03` | `05` / M3 | `FUNC-011` | Normalized to `FUNC` |
| `FE-M3-04` | `05` / M3 | `FUNC-009` | Merged with backend staff SQL typo in `FUNC-009` |
| `FE-M3-05` | `05` / M3 | `ARCH-004` | Normalized to `ARCH` |
| `FE-M3-06` | `05` / M3 | `SEC-010` | Merged with `SEC-M5-10` |
| `FE-M3-07` | `05` / M3 | `FUNC-002`, `PERF-006` | Exam fallback in `FUNC-002`; SSE backoff in `PERF-006` |
| `FE-M3-08` | `05` / M3 | `ARCH-006` | Normalized to `ARCH` |
| `FUNC-M4-01` | `04` / M4 | `SEC-001` | Merged with `SEC-M5-01` |
| `FUNC-M4-02` | `04` / M4 | `FUNC-003` | Merged with `ARCH-M2-03`, `UX-M3-03`, `PROD-M2-04` |
| `FUNC-M4-03` | `04` / M4 | `SEC-007`, `FUNC-008`, `FUNC-003` | Device bypass (`SEC-007`), web multi-device lock (`FUNC-008`), inline OTP/reset (`FUNC-003`) |
| `FUNC-M4-04` | `04` / M4 | `FUNC-004`, `SEC-007`, `FUNC-008` | Branch persistence in `FUNC-004`; `04` inline device lock in `SEC-007`/`FUNC-008` |
| `FUNC-M4-05` | `04` / M4 | `FUNC-001`, `FUNC-004` | Fragment `FUNC-M4-05` in `FUNC-001`; `04` inline branch section in `FUNC-004` |
| `FUNC-M4-06` | `04` / M4 | `FUNC-005`, `FUNC-004` | Fragment `FUNC-M4-06` in `FUNC-005`; `04` inline access-control/0 Qs in `FUNC-004` |
| `FUNC-M4-07` | `04` / M4 | `FUNC-002`, `FUNC-004` | Fragment `FUNC-M4-07` in `FUNC-002`; `04` inline 0 Qs in `FUNC-004` |
| `FUNC-M4-08` | `04` / M4 | `FUNC-006`, `FUNC-005` | Fragment `FUNC-M4-08` in `FUNC-006`; `04` inline access requests in `FUNC-005` |
| `FUNC-M4-09` | `04` / M4 | `FUNC-007`, `FUNC-001` | Fragment `FUNC-M4-09` in `FUNC-007`; `04` inline payment approval in `FUNC-001` |
| `FUNC-M4-10` | `04` / M4 | `FUNC-012`, `FUNC-001`, `FUNC-004` | Fragment `FUNC-M4-10` in `FUNC-004`/`FUNC-012`; `04` inline mobile payment in `FUNC-001` |
| `FUNC-M4-11` | `04`, `06` / M4 | `PROD-001`, `UX-002`, `FUNC-002` | Fragment `FUNC-M4-11` in `PROD-001`/`UX-002`; `04`/`06` inline exam persistence in `FUNC-002` |
| `FUNC-M4-12` | `04` | `FUNC-002` | Merged into `FUNC-002` (retake/mobile exam fallback) |
| `FUNC-M4-13` | `04` | `FUNC-006` | Merged into `FUNC-006` (Placement Missions) |
| `FUNC-M4-14` | `04` | `FUNC-007` | Merged into `FUNC-007` (Spaced Repetition) |
| `FUNC-M4-15` | `04` | `FUNC-012` | Merged into `FUNC-012` (Profile/Feedback/Notifications) |
| `FUNC-M4-16` | `04` | `UX-002`, `UI-007`, `PROD-001` | Admin/CM navigation (`UX-002`), revision table col mismatch (`UI-007`), mock/maintenance (`PROD-001`) |
| `FUNC-M4-17` | `04` | `FUNC-009` | Merged into `FUNC-009` (staff update SQL typo) |
| `BE-M4-01` | `06` / M4 | `ARCH-001`, `SEC-008` | Fragment `BE-M4-01` in `ARCH-001`; `06` inline RBAC in `SEC-008` |
| `BE-M4-02` | `06` / M4 | `ARCH-003`, `SEC-019`, `SEC-016` | Fragment `BE-M4-02` in `ARCH-003`/`SEC-019`; `06` inline SSE auth in `SEC-016` |
| `BE-M4-03` | `06` / M4 | `SEC-008`, `FUNC-009`, `SEC-005` | Fragment `BE-M4-03` in `SEC-008`/`FUNC-009`; `06` inline SQL in `SEC-005`/`FUNC-009` |
| `BE-M4-04` | `06` / M4 | `FUNC-002`, `DATA-002`, `SEC-016` | Fragment `BE-M4-04` in `SEC-016`/`FUNC-002`/`DATA-002`; `06` inline exam scoring in `FUNC-002` |
| `BE-M4-05` | `06` / M4 | `SEC-004`, `PERF-001`, `SEC-009`, `FUNC-007` | Fragment `BE-M4-05` in `SEC-004`/`PERF-001`; `06` inline revision in `SEC-009`/`FUNC-007` |
| `BE-M4-06` | `06` / M4 | `ARCH-002`, `SEC-014`, `DATA-001` | Fragment `BE-M4-06` in `ARCH-002`/`SEC-014`/`DATA-001`; `06` inline cron `DATE` in `DATA-001` |
| `BE-M4-07` | `06` | `DATA-002` | Merged into `DATA-002` (pool tx, client leaks, `FOR UPDATE` locks) |
| `BE-M4-08` | `06` | `SEC-004`, `PERF-001` | Merged into `SEC-004` & `PERF-001` (dual cache poisoning/staleness) |
| `BE-M4-09` | `06` | `ARCH-002` | Merged into `ARCH-002` (retry/timeout/headersSent) |
| `DATA-M4-01` | `07` / M4 | `DATA-003` | Merged with `OPS-M2-04` drift part |
| `DATA-M4-02` | `06`, `07` / M4 | `DATA-001`, `DATA-002` | Column mismatches/orphans in `DATA-001`; pool tx in `DATA-002` |
| `DATA-M4-03` | `07` / M4 | `DATA-004` | Direct 1:1 mapping |
| `DATA-M4-04` | `07` / M4 | `PERF-002`, `DATA-005` | Fragment `DATA-M4-04` in `PERF-002`; `07` §3.2 `plan_mappings` in `DATA-005` |
| `DATA-M4-05` | `07` / M4 | `OPS-005`, `DATA-006` | Fragment `DATA-M4-05` in `OPS-005`; `07` §4.2 indexes in `DATA-006` |
| `DATA-M4-06` | `07` | `OPS-005` | Merged into `OPS-005` (backup & rollback risks) |
| `ARCH-M4-01` | `06` | `ARCH-001` | Merged into `ARCH-001` |
| `ARCH-M4-02` | `06` | `ARCH-003` | Merged into `ARCH-003` |
| `ARCH-M4-03` | `06` | `ARCH-003`, `SEC-019` | Merged into `ARCH-003` & `SEC-019` |
| `OPS-M4-01` | `07` | `OPS-005` | Merged into `OPS-005` |
| `PERF-M4-01` | `06` | `SEC-004`, `PERF-001` | Merged into `SEC-004` & `PERF-001` |
| `PERF-M4-02` | `06` | `ARCH-002` | Merged into `ARCH-002` |
| `PERF-M4-03` | `07` | `PERF-002` | Merged into `PERF-002` |
| `PERF-M4-04` | `07` | `DATA-006`, `PERF-004` | Merged into `DATA-006` & `PERF-004` |
| `SEC-M4-01` | `04`, `06` | `SEC-001`, `SEC-008` | `04` signup escalation in `SEC-001`; `06` missing `authorize()` in `SEC-008` |
| `SEC-M4-02` | `06` | `SEC-005` | Merged into `SEC-005` (SQL identifier interpolation) |
| `SEC-M5-01` | `18` / M5 | `SEC-001` | Direct 1:1 mapping (+ `FUNC-M4-01`) |
| `SEC-M5-02` | `18` / M5 | `SEC-002` | Direct 1:1 mapping (+ `ARCH-M2-02`) |
| `SEC-M5-03` | `18` / M5 | `SEC-003` | Direct 1:1 mapping |
| `SEC-M5-04` | `18` / M5 | `SEC-004` | Direct 1:1 mapping (+ `PERF-M1-01`, `BE-M4-05`) |
| `SEC-M5-05` | `18` / M5 | `SEC-005` | Direct 1:1 mapping (+ `SEC-M4-02`) |
| `SEC-M5-06` | `18` / M5 | `SEC-006` | Direct 1:1 mapping |
| `SEC-M5-07` | `18` / M5 | `SEC-007` | Direct 1:1 mapping (+ `FUNC-M4-03`) |
| `SEC-M5-08` | `18` / M5 | `SEC-008` | Direct 1:1 mapping (+ `BE-M4-03`) |
| `SEC-M5-09` | `18` / M5 | `SEC-009` | Direct 1:1 mapping (+ `BE-M4-05`) |
| `SEC-M5-10` | `18` / M5 | `SEC-010` | Direct 1:1 mapping (+ `FE-M3-06`) |
| `SEC-M5-11` | `18` / M5 | `SEC-011` | Direct 1:1 mapping |
| `SEC-M5-12` | `18` / M5 | `SEC-012` | Direct 1:1 mapping |
| `SEC-M5-13` | `18` / M5 | `SEC-013` | Direct 1:1 mapping |
| `SEC-M5-14` | `18` / M5 | `SEC-014` | Direct 1:1 mapping (+ `BE-M4-06`, `OPS-M2-06`) |
| `SEC-M5-15` | `18` / M5 | `SEC-015` | Direct 1:1 mapping |
| `SEC-M5-16` | `18` / M5 | `SEC-016` | Direct 1:1 mapping (+ `BE-M4-04`) |
| `SEC-M5-17` | `18` / M5 | `SEC-017` | Direct 1:1 mapping |
| `SEC-M5-18` | `18` / M5 | `SEC-018` | Direct 1:1 mapping |
| `SEC-M5-19` | `18` / M5 | `SEC-019` | Direct 1:1 mapping (+ `BE-M4-02`, `ARCH-M4-03`) |
| `SEC-M5-20` | `18` / M5 | `SEC-020` | Direct 1:1 mapping (+ `ARCH-M2-04`, `PERF-M1-05`) |
