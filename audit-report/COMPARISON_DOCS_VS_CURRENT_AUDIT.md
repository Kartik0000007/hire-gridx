# HireGrid Comparison Report: Old Audit (`docs/audit/`) vs. New Audit (`audit-report/`)

**Easy-to-Read Side-by-Side Summary**  
- **Old Audit (`docs/audit/`):** Conducted on **2026-12-26** (`100` issues found: `19 P0` critical, `43 P1` high, `36 P2` medium, `2 P3` low; Static Score: **39.5 / 100**).
- **New Audit (`audit-report/`):** Conducted on **2026-12-28** on the latest workspace code (**47** consolidated issues: **11 P0** critical, **18 P1** high, **12 P2** medium, **6 P3** low; Overall Production Readiness: **1 / 10**).

---

## 1. The Short Story (In Plain English)

Think of HireGrid like a house that failed its first safety inspection on **Dec 26**:
- Between **Dec 26 and Dec 28**, someone worked hard and **fixed several of the biggest, scariest security holes**—stopping strangers from signing up as Admins, removing hardcoded master passwords, locking down leaked quiz answers, blocking SQL injection, adding database payment transactions, hashing OTPs, and building a real Forgot Password flow.
- **However**, two things keep the platform unlaunchable right now:
  1. **Unfinished edits broke startup/build:** While editing database setup (`init.js`) and UI components, **syntax typos** slipped in that make the backend crash before starting and stop the frontend production build from compiling. Several new security fixes (like `DOMPurify` and `logout`) were also only wired halfway.
  2. **Several old problems remain open:** File upload validation bypass, admin dashboard fake charts/dead tabs, missing frontend tests, and accessibility/SEO gaps were still there on Dec 28.

| Big Picture Item | Old Audit (`2026-12-26`) | New Audit (`2026-12-28`) | Change |
|---|---|---|---|
| **Production Verdict** | `NOT READY` (`19 P0`, `43 P1`) | `NOT READY — BLOCKED` (`11 P0`, `18 P1`) | **P0/P1 count cut roughly in half**, but blocked by build/boot syntax errors |
| **Total Issues Tracked** | 100 (19 P0 · 43 P1 · 36 P2 · 2 P3) | 47 grouped findings (11 P0 · 18 P1 · 12 P2 · 6 P3) | Many old security bugs fixed; remaining ones consolidated |
| **Can Backend Boot?** | Passed syntax check (`118/119` JS OK) | **NO — Crashes on `init.js:447`** | ⚠️ **New Regression** |
| **Can Frontend Build?** | Could not test (`node_modules` missing) | **NO — Fails on 4 JSX/JS syntax errors** | ⚠️ Now testable, **blocked by typos** |
| **Dependencies & `.env` Present?** | Missing locally (`NOT VERIFIED`) | Installed & Playwright UI tested live | ✅ **Now testable in browser** |

---

## 2. Side-by-Side Scorecard Comparison (Old Audit vs. New Audit)

> **How to read this table:**  
> - The **Old Audit (`docs/audit/15-project-scorecard.md`)** scored each area out of **100** (overall weighted score: **39.5 / 100**).  
> - The **New Audit (`audit-report/MASTER_AUDIT_REPORT.md`)** scored each area out of **10** (to make comparing easy, `45 / 100` is like `4.5 / 10`).  
> - **Why did some numbers go *down* even though bugs were fixed?** On Dec 26, `node_modules` were missing so the frontend build could not be tested, and `init.js` parsed cleanly. By Dec 28, we could run `vite build`, `oxlint`, and Playwright live—which exposed new boot/build crashes in `init.js` and 3 React files.

| Area / Dimension | Previous Score (`docs/audit/`, out of 100) | New Score (`audit-report/`, out of 10) | Movement | Easy Reason Why |
|---|---|---|---|---|
| **Overall / Production Readiness** | **39.5 / 100** (`NOT READY`) | **1 / 10** (`NOT READY — BLOCKED`) | ⬇️ Blocked by crashes | Major security fixes landed, but new typos prevent backend boot & frontend build. |
| **Security** | **22 / 100** *(~2.2 / 10)* | **2 / 10** | ➡️ Same critical tier | 6 huge holes fixed (signup admin, secrets, SQLi, cache leak, Google token, OTPs), **but** XSS, upload bypass, `/logout` crash & XP exploits remain P0. |
| **Backend** | **45 / 100** *(~4.5 / 10)* | **2 / 10** | ⬇️ Regressed | `init.js:447` syntax error crashes server startup, `/logout` throws `500`, and SSE still gives `401`. |
| **Database** | **48 / 100** *(~4.8 / 10)* | **3 / 10** | ⬇️ Regressed | Neon SSL verification improved (`SEC-013`), **but** both `init.js` and `test_init.js` now fail JS syntax checks. |
| **Frontend** | **48 / 100** *(~4.8 / 10)* | **3 / 10** | ⬇️ Newly exposed | Now testable with `vite build`/`oxlint`: 4 parse errors block building, plus live React loop error & locked Admin button. |
| **Code Quality** | *(Combined in Frontend/Backend above)* | **4 / 10** | 🆕 Scored separately | `oxlint` ran and found 4 syntax errors + 195 warnings (174 unused vars, 15 hook bugs), plus duplicate legacy backend folders. |
| **Functionality** | **42 / 100** *(~4.2 / 10)* | **3 / 10** | ⬇️ Still broken | Forgot Password & dynamic branches were fixed, **but** backend crash, broken SSE/checkout, fake admin charts & dead tabs block real flows. |
| **UI / UX** | **48 / 100** *(UI 52, UX 44)* + **Resp 55 / 100** | **5 / 10** | ➡️ Roughly steady | Mock CS subjects on student home improved & Playwright proved 0px overflow on login screens, **but** `SYSTEM ONLINE` lies & buttons lock. |
| **Accessibility (WCAG 2.2 AA)** | **38 / 100** *(~3.8 / 10)* | **4 / 10** | ➡️ Steady | Same `2/2` unlabeled auth inputs, `tabIndex={-1}` on password toggle, and dim low-contrast text verified live in Playwright. |
| **Architecture** | **50 / 100** *(~5.0 / 10)* | **4 / 10** | ⬇️ Slightly lower | Coexisting old/new backend folders, leftover Firebase code, and 2,400+ line React files remain uncleaned. |
| **Performance** | **48 / 100** *(~4.8 / 10)* | **4 / 10** | ⬇️ Slightly lower | Production bundle fails to build, oversized React components re-render every 1s timer tick, and reorder fires N+1 POSTs. |
| **SEO** | **32 / 100** *(~3.2 / 10)* | **2 / 10** | ➡️ Same low tier | Still missing `<meta name="description">`, Open Graph tags, `robots.txt`, `sitemap.xml`, and a real 404 page. |
| **Testing / QA** | **24 / 100** *(~2.4 / 10)* | **2 / 10** | ➡️ Steady | `cm_rbac_platform.test.js` still passes (5/5), **but** there are still 0 frontend tests and `jest`/`supertest` sit unused. |
| **DevOps & Deployment** | **40 / 100** *(~4.0 / 10)* | **2 / 10** | ⬇️ Regressed | New CI files were added (good intent!), **but** target wrong folders, mask failures with `|| echo`, root `vercel.json` is invalid JSON, and local `.env` points to a placeholder domain. |
| **Scalability** | *(Not scored separately)* | **3 / 10** | 🆕 Scored separately | Single-process memory caches, rate limits & SSE maps block multi-server scaling. |
| **Docs & Product Completeness** | **42 / 100** *(Docs 45, Prod 40)* | *(Covered in Functional/Deployment)* | ➡️ Merged into domains | Privacy Policy, Terms & account deletion still missing (`HG-029`). |

---

## 3. What Actually Improved! (Fixed or Mostly Fixed Since `docs/audit/`)

Here are the real improvements verified directly in the code between **Dec 26** and **Dec 28**:

| Area | What Was Wrong in `docs/audit/` | What Improved in Latest Code (`audit-report/`) | Status |
|---|---|---|---|
| **1. Public Admin Signup (`SEC-001`)** | Anyone signing up at `/api/auth/signup` could pass `"role": "admin"` and immediately become a Super Admin. | `auth.service.js:31` now forces `const role = "student"` on public signup. Only existing Admins can create staff accounts. | ✅ **Fixed** |
| **2. Hardcoded Passwords & Secrets (`SEC-003`)** | If `.env` forgot `JWT_SECRET`, a hardcoded public fallback key was used. Plus an email-less master password let anyone log into any Admin account. | `env.js:81-85` refuses to start unless `JWT_SECRET` is >= 32 characters. `auth.service.js:138-140` removed the master password override and requires real email + `bcrypt` password checks. | ✅ **Fixed** |
| **3. Security Headers Middleware (`SEC-002`)** | `app.js` imported `{ helmetOptions }`, which didn't exist (`undefined`), turning off custom CSP & clickjacking rules. | `app.js:10,25` now imports the real `helmetConfig`, and `security.js:7` removed `'unsafe-inline'` and `'unsafe-eval'` from `scriptSrc`. | ✅ **Fixed** |
| **4. Leaked Paid Questions & Answers in Cache (`SEC-004` / `FUNC-002`)** | `cacheResponse` shared one paid student's question list & answer keys with free students and other branches. Also retakes leaked `correctAnswerIndex`. | `api.routes.js:52-88` removed `cacheResponse` from user/branch-filtered routes, and `modules.service.js:56-62` never sends `correctAnswerIndex` to students before review. | ✅ **Fixed** |
| **5. SQL Injection in Filters & Sorting (`SEC-005`)** | `queryBuilder.js` and `modules.repository.js` put user `where_*` and `orderBy` parameters straight into SQL queries. | `queryBuilder.js:194` & `modules.repository.js:249` now check column names against `COLUMN_ALLOWLIST` and reject unknown fields with HTTP `400`. | ✅ **Fixed** |
| **6. Google Login Verification (`SEC-006`)** | Google login accepted tokens from *any* third-party app without checking `aud`, `iss`, or `email_verified`. | `auth.service.js:245-269` verifies `aud === GOOGLE_CLIENT_ID`, valid Google `iss`, and `email_verified === true`. | ✅ **Fixed** |
| **7. Database SSL Verification (`SEC-013`)** | Database connection accepted unverified certificates (`rejectUnauthorized: false`). | `database.js:14` switched Neon PostgreSQL SSL to `rejectUnauthorized: true`. | ✅ **Fixed** |
| **8. Student Profile Privacy, Admin Routes & Premium Guard (`SEC-008`)** | Students could read other people's profiles (`GET /users/:id`), hit `/parse-mcq` (costing AI money), overwrite `/gate/*`, or submit fake `/scores`, and Content Managers could grant free `hasFullPremium`. | Added `authorize()` guards on `/parse-mcq`, `POST /scores`, `/gate/*`, `/users`, `/purchases`, `/admin/revision-modules*`. Students can only read their own `/users/:id`, and `hasFullPremium`/`maxDevices` edits are locked to Admins (`users.service.js:69-88`). | ✅ **Mostly Fixed** *(Admin revision-questions & client `createDeviceRequest` still open)* |
| **9. OTP Security & Working Forgot Password (`SEC-014` / `FUNC-003`)** | OTPs were saved as plain text, "Forgot Password?" was non-clickable fake text, and signup branches were hardcoded strings. | `otp.service.js` hashes OTPs with `bcrypt` and locks after 5 wrong guesses. Backend `/forgot-password` + `/reset-password` exist, and `StudentAuth.jsx` now has a working Forgot/Reset UI and fetches `/branches/active` from backend (`UX-003`). | ✅ **Fixed** *(Still check SMTP log print on failure)* |
| **10. Real-Money Payments & Transactions (`FUNC-001` / `DATA-002`)** | Approving a payment granted zero plan access, and clients could tamper with payment amounts. | `plans.service.js:295-350` derives prices from the `plans` table on the server, locks rows inside `BEGIN ... FOR UPDATE`, and integrates Razorpay (`razorpay.service.js`, `payment.service.js`) + `/payment-requests/my`. | 🟡 **Much Better** *(Frontend checkout still mismatches `subject`/`topic`/`exam` types & skips cache refresh)* |
| **11. Production Storage Guard & CI Files (`OPS-003` / `OPS-004`)** | Server happily started in production using temporary local disk storage, and zero CI workflows existed. | `env.js:6` crashes if `STORAGE_PROVIDER=local` outside development. CI files (`.github/workflows/backend-ci.yml`, `web-ci.yml`, `mobile-ci.yml`) were created, and `node_modules` were installed locally. | 🟡 **Started** *(CI workflows still fail silently via `|| echo` & target wrong folders)* |
| **12. Fake Student Dashboard Telemetry (`PROD-001`)** | Student dashboard showed hardcoded CS subjects (`DSA 75%`), `"kaju"`, and fake leaderboard names (`Ananya Patel`). | `StudentDashboardView.jsx:36-77` removed the fake CS subjects and fake leaderboard defaults in favor of real props/empty states, and added `StudentRevisionView.jsx`. | 🟡 **Mostly Fixed** *(Some field mismatches like `lb.score` and broken JSX quote at line 196 remain)* |

---

## 4. What Broke Recently (New Problems Found in `audit-report/`)

These issues **did not exist** (or were not broken this way) during the Dec 26 audit—they were introduced while applying fixes between Dec 26 and Dec 28:

1. **Backend Database Setup Won't Start (`HG-001` — P0):**  
   On Dec 26, `src/database/init.js` passed `node --check`. On Dec 28, an unclosed backtick string at **line 447** (`SyntaxError: Unexpected identifier 'INTO'`), top-level `await` outside `initDb()`, and a syntax typo in `test_init.js:673` prevent the backend server from booting at all.
2. **Frontend Production Build Fails (`HG-002` — P0):**  
   Running `npx vite build` fails in 5 seconds because of 4 typos:
   - `StudentDashboardView.jsx:196`: nested quotes inside `className="..."`
   - `AdminMaintenanceTab.jsx:217`: placeholder code `total += --;`
   - `AdminSystemHealthTab.jsx:101`: invalid escaped quotes `\"Recent Student\"`
3. **Half-Finished Logout & Token Revocation (`HG-005` — P0):**  
   Someone added `logout()` and `token_version` checks, but:
   - `logout()` calls `authRepo.incrementTokenVersion(userId)` which **does not exist** (crashes with HTTP `500`),
   - `auth.middleware.js:28` wrote `algorithm` instead of `algorithms`,
   - `auth.middleware.js:30` checks `req.user` *before* setting `req.user = decoded` on line 33.
4. **Placeholder Backend URL in Local `.env` (`HG-010` — P0):**  
   Playwright testing showed the running frontend tries to call `https://your-backend-domain.onrender.com/health` and fails with `ERR_NAME_NOT_RESOLVED`.
5. **Broken `oxlint`/Playwright Errors Surfacing Live (`HG-015`, `HG-016` — P1):**  
   With packages now installed, we ran live checks and confirmed:
   - Submitting an empty Operator Login form (`/admin`) permanently freezes the `AUTHENTICATE` button (`HG-015`),
   - Navigating to `/student-dashboard` with an invalid token triggers 8 React `"Maximum update depth exceeded"` errors (`HG-016`),
   - `AdminUsersTab.jsx:748` lets admins create `"super_admin"` users who get locked out (`403`) because backend only recognizes `"admin"` (`HG-017`).

---

## 5. What Stayed Broken From `docs/audit/` (Still Need Fixing!)

These issues were flagged on **Dec 26** and are **still present** on **Dec 28**:

1. **XSS in SVG Diagrams & Mermaid (`SEC-M5-10` -> `HG-003` — P0):**  
   `dompurify` was added to `package.json`, **but wasn't actually called** in `SvgDiagram.jsx:136` or `MathText.jsx:14, 38` (which still uses `securityLevel: "loose"`).
2. **Unsafe Local File Upload (`SEC-M5-11` -> `HG-004` — P0):**  
   Leaving out `?fileSize` on `/local-upload` still skips file validation, allowing `.html`/`.svg` uploads. Plus `deleteFile()` lacks path-boundary verification, and WebP header checking checks `length > 8` on a 4-byte slice.
3. **Google Login Device-Limit Backdoor (`SEC-M5-07` -> `HG-005` — P0):**  
   Fixed in password `login()`, **but missed in `googleLogin()`** (`auth.service.js:284`), where `|| platform === "app"` still lets web users bypass device limits!
4. **Revision Test Paywall Bypass & Unlimited XP Replay (`SEC-M5-09` -> `HG-006` — P0):**  
   `startRevisionTest` still skips `verifyUserItemAccess()`, and `submitRevisionTest` never marks a session as consumed—letting users replay `correctAnswers` infinitely for XP.
5. **Unprotected `/admin/revision-questions*`, Client `createDeviceRequest` Status, & Exam Time/XP Bypass (`HG-007`, `HG-008`, `HG-009` — P0):**  
   Missing `authorize()` on `/admin/revision-questions*`, `createDeviceRequest` accepts client `status`/`userId`, exam `submitExamAttempt` ignores expired timers & grants repeat XP, and `platformHelper.js:244` still fails open on `!user`.
6. **SSE Stream `401` Error & Wildcard CORS (`SEC-M5-15/16` -> `HG-012` — P1):**  
   Browser `EventSource` still gets blocked (`401`) by router-level `authenticate`, and SSE sets `Access-Control-Allow-Origin: *`.
7. **Admin/Content Manager Dead Tabs & Fake Charts (`UX-002` / `PROD-001` -> `HG-018`, `HG-019` — P1):**  
   `AdminDashboard` still hardcodes `"saumya14@gmail.com"`, several admin tabs remain unreachable from the sidebar, `AdminOverviewTab` & `ContentManagerDashboard` still show synthetic/zero charts, and `AdminMaintenanceTab` still has mock counters.
8. **Accessibility, SEO, Privacy Policy & Testing (`A11Y`, `SEO`, `PROD`, `QA` -> `HG-026`, `HG-029`, `HG-030`, `HG-032` — P1/P2):**  
   - Still **0 frontend tests**, unused Jest/Supertest, and CI pipelines mask failures with `|| echo` (`HG-011`, `HG-026`).
   - Auth inputs remain unlabeled (`2/2`), password toggle still has `tabIndex={-1}`, and dim card text still fails WCAG contrast (`HG-030`).
   - Still no Privacy Policy, Terms & Conditions, account deletion (`HG-029`), or SEO meta description / `robots.txt` / `sitemap.xml` (`HG-032`).
   - Mobile Android config still allows cleartext traffic and user-installed CAs (`AndroidManifest.xml:10`, `network_security_config.xml`), and web auth still stores 7-day JWTs in `localStorage` (`HG-010`).

---

## 6. Bottom-Line Scoreboard (Easy Takeaway)

| Question | Answer |
|---|---|
| **Did security get better since `docs/audit/`?** | **YES — dramatically on the backend core.** The worst instant-hack holes (anyone signing up as Admin, hardcoded fallback secrets, leaked question/answer cache, SQL injection, unverified Google tokens, plain-text OTPs) **were fixed**. |
| **Why is it still blocked from production?** | **Two reasons:** (1) Unfinished code changes left fatal syntax typos in `init.js` (backend won't start) and 3 React files (`vite build` fails), plus half-wired `logout`/`DOMPurify` fixes; (2) several remaining P0/P1 bugs (`HG-003`–`HG-011`) still leave XSS, file upload, revision/exam cheating, and dead UI features exposed. |
| **What should be fixed first?** | Fix the 4 syntax typos (`init.js:447` + 3 React files) and local `.env` URL (`Stage 0`), then finish the half-wired fixes (`DOMPurify`, `logout`/`token_version`, `googleLogin`, `/local-upload`, revision RBAC) in `Stage 1` of [REMEDIATION_ROADMAP.md](file:///c:/d%20drivee%20data/vibe%20coding/hiregridx/audit-report/REMEDIATION_ROADMAP.md). |
