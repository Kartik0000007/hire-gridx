# 18 — Security & Vulnerability Audit (Non-Destructive Source, Config & Dependency Review)

**Audit Target:** `HireGrid_WebVersion` (`hire_grid_backend/`, `hire_grid/`, `HireGridX/`, `.github/`)  
**Methodology:** Non-destructive static source, configuration, and lockfile dependency review aligned to **OWASP Top 10:2025** (`A01`–`A10`) and mobile/API security best practices.  
**Audit Boundaries:** Zero application edits, zero `.env` reads, zero exposed credential/secret values, zero active exploitation, and zero exploit payloads or PoCs.

---

## 1. Executive Security Summary & Release Dependency Notice

The codebase implements useful defensive building blocks—`bcrypt` password hashing, `helmet`, `cors`, `express-rate-limit`, `FlutterSecureStorage` (`encryptedSharedPreferences`), Android `FLAG_SECURE`, and parameterized `pg` queries across most controllers. However, **critical breaks in authentication, authorization, caching, query building, and transport security** leave the platform **NOT READY** for production exposure without remediation.

### Key Risk Highlights
1. **Unauthenticated Admin/CM Signup (`SEC-M5-01`, P0):** `POST /api/auth/signup` accepts a client-supplied `role` and inserts directly into `admin_users` or `content_managers`, issuing a valid privileged JWT immediately.
2. **Custom Helmet CSP Silently Ignored (`SEC-M5-02`, P0):** `src/app.js` imports `{ helmetOptions }` from `src/config/security.js`, which actually exports `{ helmetConfig }`; `helmet(undefined)` runs with generic defaults instead of the intended CSP and `frame-ancestors 'none'`.
3. **Hardcoded Fallback Secrets & Admin Login Backdoors (`SEC-M5-03`, P0):** `src/config/env.js` provides hardcoded fallback string literals for `JWT_SECRET`, `DB_PASSWORD`, and `ADMIN_PASSWORD`, bypassing fail-closed checks and enabling an email-less Super Admin fallback login path.
4. **Premium & Cross-Branch Cache Bypass (`SEC-M5-04`, P0):** `cacheResponse` keys on `platform:roleGroup:url` without `userId`, `branchId`, or entitlement checks—serving one paid/completed student's `GET /api/modules/:id/questions` response (with answers) to free/other-branch students for 60 seconds.
5. **SQL Injection in Dynamic Query Helpers (`SEC-M5-05`, P0):** `queryBuilder.js` and `modules.repository.js` interpolate `where_*`, `orderBy`, and `orderDir` query parameters directly into SQL clauses without column/direction allowlists.
6. **Unvalidated Google OAuth Token Claims (`SEC-M5-06`, P0):** `googleLogin` never verifies `payload.aud`, `payload.iss`, or `payload.email_verified`, allowing tokens issued for unrelated Google OAuth apps to auto-link and sign into matching email accounts.

> **Mandatory Release Dependency Notice:** Static source, configuration, and lockfile review does not substitute for runtime adversarial verification. **An independent live penetration test** (covering auth/session workflows, RBAC matrix, file upload/R2 storage, rate-limit efficacy under reverse proxies, mobile binary/TLS inspection, and live security headers) **is required as a separate release dependency prior to production launch**, after Phase 1–2 security remediations are implemented in a staging environment.

### Verification Coverage & `NOT VERIFIED` Areas

| Security Area | Verification Method | Status | Reason / Scope |
|---|---|---|---|
| Backend Source, Routes, Middlewares, SQL & Auth | Full static inspection (`hire_grid_backend/src/`) | **Verified** | All active modules, services, middlewares, and configs inspected |
| Web Frontend XSS, Storage, Headers & Config | Full static inspection (`hire_grid/src/`, `vercel.json`) | **Verified** | Inspected `MathText`, `SvgDiagram`, `api.js`, `realtime.js`, `authGuard.js` |
| Mobile Client Storage, TLS, Manifest & Native Channels | Static inspection (`HireGridX/`) | **Verified** | Inspected `AndroidManifest.xml`, `network_security_config.xml`, `MainActivity.kt`, `AppDelegate.swift`, `dio_client.dart`, `token_storage.dart` |
| Live Dependency Vulnerability Lookup (`npm audit` / `flutter pub outdated`) | Lockfile structure verified; advisory DB lookup blocked | **`NOT VERIFIED`** | `node_modules` absent, sandbox npm registry returned `403 Forbidden`, and Flutter/Dart SDK is not installed locally |
| Runtime HTTP Response Headers, Rate-Limit Proxy Behavior, & Live TLS Handshake | Not executed | **`NOT VERIFIED`** | Audit-only mode with no local DB/server boot or live endpoint testing |
| Independent Live Penetration Test | Out of audit-only scope | **`NOT VERIFIED`** | Separate pre-launch release dependency |

---

## 2. Threat Model & Attack Surface Overview

- **Assets:** Student PII (`users`: email, branch, semester, scores), staff credentials (`admin_users`, `content_managers`), JWT signing keys, paid exam banks/solutions (`questions`, `exam_questions`), payment/UPI/QR configuration (`settings`, `plans`, `payment_requests`), R2/Gemini API credentials, and leaderboard integrity (`placement_mission_attempts`).
- **Threat Actors:** Unauthenticated internet actors, authenticated free-tier students seeking premium content/score tampering/privilege escalation, malicious or compromised Content Managers crossing platform/admin boundaries, and local-network MITM adversaries targeting mobile traffic.
- **Trust Boundaries:**
  1. Public internet → Express (`helmet`, `cors`, `platformMiddleware`, `rateLimit`)
  2. Authenticated JWT boundary (`authenticate`, `authorize`, `verifyUserItemAccess`)
  3. Express → PostgreSQL/Neon (`pg` Pool TLS + parameterized queries)
  4. Express → External APIs (`oauth2.googleapis.com`, `@google/genai`, Gmail SMTP, Cloudflare R2)
  5. Mobile/Web Clients → Browser `localStorage` / Android `EncryptedSharedPreferences` / Native WebView/DOM sinks

---

## 3. Domain-by-Domain Security Analysis

### 3.1 Authentication, Session/Token & OTP Handling
- **Privilege Escalation in Public Signup (`SEC-M5-01`):** `src/modules/auth/auth.routes.js:8` exposes `POST /api/auth/signup` without authentication. `auth.service.js:23-74` defaults `role = "student"` but accepts any caller-supplied `role`, routing `content_manager` to `content_managers` and any other value (including `"admin"`) to `admin_users` (`auth.repository.js:87-105`), then immediately returns a signed JWT (`auth.service.js:70`).
- **Hardcoded Fallback `JWT_SECRET` & `ADMIN_PASSWORD` (`SEC-M5-03`):** `src/config/env.js:12` falls back to a literal string for `JWT_SECRET` whenever the environment variable is unset, which prevents the defensive `if (!JWT_SECRET)` checks in `auth.middleware.js:7`, `auth.service.js:14`, and `storage.routes.js:11` from ever firing. Likewise, `env.js:18-19` hardcodes default `ADMIN_EMAIL` and `ADMIN_PASSWORD` fallbacks, seeded into `admin_users` by `init.js:469-481` and accepted as a master override password across all admin accounts (`auth.service.js:162,206`) via timing-unsafe `===`, including an email-less `isAdminLogin: true` loop (`auth.service.js:148-170`).
- **Google OAuth Token Validation Gaps (`SEC-M5-06`):** `auth.service.js:253-286` verifies ID tokens via `https://oauth2.googleapis.com/tokeninfo?id_token=${credential}` (unencoded interpolation) and checks only `email` and `googleId`, omitting `aud` (Client ID), `iss`, and `email_verified` verification. Matching emails are auto-linked (`linkGoogleAccount`), enabling cross-app token account takeover.
- **Device-Limit Bypass (`SEC-M5-07`):** While `platform.middleware.js:51-60` requires `x-platform: app` + `x-app-key` (`timingSafeEqual`) to set `req.isTrustedApp = true`, `auth.controller.js:20-31,67-78` sets `isApp = true` whenever `req.platform === "app"` (which is the **default** when `x-platform` is omitted per `platform.middleware.js:46`) or when spoofable headers (`x-platform: app`, `x-requested-with`, `x-client-platform`) are sent without `x-app-key`.
- **OTP Storage, Enumeration & Log Leakage (`SEC-M5-14`):** `otp.service.js:44-127` stores registration/verification OTPs in plaintext (`otps.otp`) and compares with `!==`, whereas `saveLoginOtp`/`verifyLoginOtp` (`otp.service.js:190-270`) use `bcrypt` hashing (yet `/auth/login/verify-otp` and `/auth/login/resend-otp` referenced by `StudentAuth.jsx:186,214` are not even mounted in `auth.routes.js`). `email.service.js:113-116,239-242` prints plaintext OTPs to `console.log` on any SMTP failure even in production. `auth.service.js:351-355` leaks account existence on `/verify-otp`, and `auth.repository.js:79` marks `email_verified = TRUE` immediately upon signup before OTP verification.
- **Session Storage & Revocation (`SEC-M5-18`):** Web stores 7-day JWTs (`env.js:13`) in `localStorage` (`api.js:163`, `authGuard.js:12`). There is no server-side logout endpoint, token blacklist, or `token_version` check on password/role changes, and `jwt.verify` omits explicit `algorithms: ["HS256"]` pinning (`auth.middleware.js:27`).

### 3.2 Authorization & Access Control Boundaries (BOLA / IDOR / RBAC)

Route-by-route review of `src/routes/api.routes.js`, `placement-mission.routes.js`, `news.routes.js`, and `storage.routes.js`:

| Route / Endpoint | Middleware Guard | Controller/Service Guard | Confirmed Gap |
|---|---|---|---|
| `POST /api/auth/signup` | `authRateLimiter` (Public) | Accepts `req.body.role` | **P0** Unauthenticated admin/CM creation (`SEC-M5-01`) |
| `GET /api/modules/:id/questions` | `authenticate`, `cacheResponse(60000)` | `verifyUserItemAccess` | **P0** Cache serves entitled student's questions/answers to free students (`SEC-M5-04`) |
| `GET /api/modules`, `/companies`, `/hierarchy-nodes` | `authenticate`, `cacheResponse(30000)` | `getUserBranchId` | **P0** Cache leaks branch-filtered content across branches (`SEC-M5-04`) |
| `GET /api/users/:id` | `authenticate` only | **None** | **P1** IDOR: any student can read any user/admin profile (`SEC-M5-08`) |
| `PUT /api/users/:id`, `POST /api/users` | `authenticate` only | Allows `admin` or `content_manager`; restricts `student` | **P1** `content_manager` can grant `hasFullPremium`, plans, and `maxDevices` (`SEC-M5-08`) |
| `GET /api/purchases` | `authenticate` only | **None** (`SELECT * FROM purchases`) | **P1** IDOR: any student can list all users' purchases (`SEC-M5-08`) |
| `POST /api/gate/branches`, `/gate/papers` | `authenticate` only | **None** | **P1** Any student can overwrite GATE branches/papers (`SEC-M5-08`) |
| `POST /api/parse-mcq` | `authenticate` only | **None** | **P1** Any student can invoke paid Gemini API (`SEC-M5-08`, `SEC-M5-19`) |
| `POST /api/scores` | `authenticate` only | Grades without `verifyUserItemAccess` or attempt check | **P1** Students can submit scores on locked/wrong-platform modules (`SEC-M5-08`) |
| `POST /api/payment-requests`, `/access-requests`, `/device-requests` | `authenticate` only | Accepts `req.body.userId` and `req.body.status` | **P1** Can forge `userId` and `status: "approved"` (`SEC-M5-08`) |
| `GET /api/revisions/start/:topicId`, `POST /api/revisions/submit` | `authenticate` | Returns answers on start; trusts client `score` on submit | **P1** Pre-test answer leak & client score tampering (`SEC-M5-09`) |
| `POST/DELETE /modules`, `/companies`, `/exams`, `/plans`, `/branches`, `/hierarchy-nodes` | `authenticate` only at router | `validateContentManagerPlatformAccess` in controller | Throws 403 for students, though fragile because `!user` returns `true` (`platformHelper.js:258`); should add `authorize("admin", "content_manager")` at route layer |
| `/api/placement-mission/*`, `/api/news/*`, `/api/admin_users/*`, `/api/settings/:id`, `/api/security-logs` (GET), `/api/audit-logs` | `authenticate` + `authorize` or controller role check | Enforced | Verified protected (`placement-mission.controller.js`, `news.routes.js`, `api.routes.js`) |

### 3.3 Input Validation, Sanitization & Query Parameterization
- **SQL Injection (`SEC-M5-05`):**
  - `src/utils/queryBuilder.js:144-179,195-207`: `where_<field>` extracts `field` directly into `${dbField} ${sqlOp} $N`; `orderBy` and `orderDir` are interpolated directly into `ORDER BY ${dbField} ${dir}`.
  - `src/modules/modules/modules.repository.js:234-249`: `getQuestionsAdmin` repeats the same `where_<field>` direct column interpolation (`q.${colName}`).
  - All other audited queries use `$1, $2...` parameterized bindings, except `admin-users.repository.js:88-96` where missing `$` prefixes in `password = ${paramIndex++}` and `allowed_platforms = ${paramIndex++}` cause SQL errors on admin updates.
- **Stored/Indirect XSS & AI Prompt Injection (`SEC-M5-10`):**
  - `hire_grid/src/components/common/SvgDiagram.jsx:138` renders `<svg>` / base64 SVG via `dangerouslySetInnerHTML` without `DOMPurify.sanitize`.
  - `hire_grid/src/components/common/MathText.jsx:7-11,35-38` initializes Mermaid with `securityLevel: "loose"` and injects rendered SVGs via `dangerouslySetInnerHTML` without sanitization.
  - `hire_grid_backend/src/modules/parser/parser.service.js:90` concatenates raw input `text` into the Gemini prompt and returns AI-generated `svg_code` unvalidated; if stored by an operator (or via `SEC-M5-08` on `/parse-mcq`), untrusted SVG/Mermaid executes in browser DOMs.

### 3.4 File Upload / Download Handling
- **Validation Gaps & Active Content Serving (`SEC-M5-11`):**
  - `storage.routes.js:54-59`: `GET /api/storage/presigned-url` runs `storageService.validateFile(fileType, Number(fileSize))` only `if (fileSize)` is provided—omitting `fileSize` bypasses MIME checks (`image/webp`, `image/png`, `image/jpeg`, `image/gif`).
  - `storage.service.js:66`: Extension is taken from user-supplied `path.extname(fileName)`, permitting `.html`/`.svg`/`.js` filenames with image MIME claims.
  - `storage.routes.js:33-36`: `POST /api/storage/local-upload` configures `multer` with `5MB` size limit but **no `fileFilter`** or magic-byte inspection.
  - `src/app.js:58`: `app.use("/uploads", express.static(storageService.LOCAL_UPLOADS_DIR))` serves uploaded files directly without forcing safe MIME/disposition or disabling script execution.
  - On the positive side, `local-upload` keys are HMAC/JWT-signed (`purpose: "local-upload"`), preventing arbitrary unauthenticated path traversal in `diskStorage` unless the fallback `JWT_SECRET` (`SEC-M5-03`) is used to forge upload tokens.

### 3.5 CORS, CSP & Security Headers
- **Dropped Backend Helmet Config (`SEC-M5-02`):** `src/app.js:10,25` passes `undefined` (`helmetOptions`) to `helmet(...)` because `src/config/security.js:21-23` exports `helmetConfig`. Even inside `security.js:7-8`, `scriptSrc` includes `'unsafe-inline'` and `'unsafe-eval'`.
- **Permissive CORS & SSE Override (`SEC-M5-15`):** `src/config/cors.js:52-69` permits `http://localhost:*` / `http://127.0.0.1:*` in production, supports `*` with `credentials: true`, and reflects all client-requested headers (`access-control-request-headers`) into `Access-Control-Allow-Headers`. `realtime.service.js:53` overrides CORS with `"Access-Control-Allow-Origin": "*"`.
- **Missing Frontend Security Headers (`SEC-M5-17`):** `hire_grid/vercel.json` specifies caching and SPA rewrites only, omitting `Strict-Transport-Security`, `Content-Security-Policy` (`frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.

### 3.6 Rate Limiting, Abuse Protection & Error Handling
- **Rate Limiting (`rateLimit.middleware.js` & `SEC-M5-16`, `SEC-M5-19`):**
  - Positive: `authRateLimiter` (20 req / 15 min) and `otpRateLimiter` (6 req / 10 min) protect `/api/auth/*`; `apiRateLimiter` (300 req / 5 min) and `sensitiveActionRateLimiter` (10 req / 1 min) protect exam start/submit.
  - Gaps: `POST /api/parse-mcq` (paid Gemini calls) and `/api/storage/*` (R2 presign/disk uploads) lack `sensitiveActionRateLimiter`; `realtime.service.js` enforces no per-user or global SSE connection cap (`connectedClients` Map). Also, `app.set("trust proxy", 1)` (`app.js:22`) relies on Render's single proxy hop; rate limiters key by IP (`req.ip`) rather than `req.user.id` for authenticated abuse.
- **Error Leakage & `NODE_ENV` Default (`SEC-M5-19`):** `env.js:5` defaults `NODE_ENV` to `"development"` (causing `error.middleware.js:18` to attach `stack` traces if `NODE_ENV` is unset), and 8 controllers (`UsersController`, `AdminUsersController`, `GateController`, `MiscController`, `ModulesController`, `CompaniesController`, `PlansController`, `BranchesController`) catch errors locally and return `res.status(500).json({ error: err.message })`, exposing internal DB/SQL details.

### 3.7 Secret Handling & Data-in-Transit Patterns (Zero Values Exposed)
- **Hardcoded Fallbacks:** `env.js:10,12,18-19` contain non-empty fallback defaults for `DB_PASSWORD`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (`SEC-M5-03`).
- **Database TLS Verification Disabled (`SEC-M5-13`):** `src/config/database.js:13-15,31-33` (and legacy `config/db.js`) sets `ssl: { rejectUnauthorized: false }`.
- **JWT in URL Query Strings (`SEC-M5-16`):** Both `hire_grid/src/lib/realtime.js:21` and `HireGridX/lib/core/network/realtime_service.dart:90` send `?token=<jwt>` on `/api/realtime/stream`, leaking tokens into logs and history.
- **Unused Client Artifacts (`SEC-M5-20`):** `hire_grid/firebase-applet-config.json` commits static Firebase project/API key metadata despite `src/firebase.js` acting solely as a REST shim; `hire_grid/package.json` includes `@google/genai` though no frontend source file imports or exposes `GEMINI_API_KEY`.
- **Logs:** `email.service.js:113-116,239-242` prints OTPs to `console.log` on SMTP failure (`SEC-M5-14`). `dio_client.dart:38-49` restricts `LogInterceptor` to `kDebugMode` with `requestBody: false` (good), though `requestHeader: true` logs `Authorization` and `x-app-key` in debug builds.

### 3.8 Dependency & Supply Chain Review
- **Lockfile Integrity:** Both `hire_grid_backend/package-lock.json` (lockfileVersion 3, 215 packages) and `hire_grid/package-lock.json` (lockfileVersion 3, 382 packages) and `HireGridX/pubspec.lock` (all dependencies with `sha256` digests) are committed.
- **Package Version Posture (`SEC-M5-20`):**
  - Manifests (`package.json`, `pubspec.yaml`) use caret (`^`) ranges; modern major releases are locked (`express@5.2.1`, `helmet@8.3.0`, `bcrypt@6.0.0`, `jsonwebtoken@9.0.3`, `multer@2.2.0`, `nodemailer@9.0.3`, `dompurify@3.4.12`, `react@19.2.7`, `vite@8.1.4`, `dio@5.11.1`, `flutter_secure_storage@9.2.4`).
  - `hire_grid/package.json` retains unused `@google/genai` (`^2.4.0`, resolved `2.11.0`), increasing client dependency/supply-chain surface unnecessarily.
  - `.github/workflows/keep_alive.yml:16` falls back to a hardcoded production Render URL if `secrets.BACKEND_URL` is unset.
- **Live Advisory Database Status:** **`NOT VERIFIED`** — `node_modules` are absent locally, sandbox npm registry access returned `403 Forbidden`, and Flutter/Dart SDK is not installed, preventing `npm audit` and `dart pub outdated` execution.

### 3.9 Mobile Client Security (`HireGridX/`)
- **Positive Controls:** `TokenStorage` (`token_storage.dart:5-7`) stores JWTs, cached user JSON, and device IDs in `FlutterSecureStorage` with `AndroidOptions(encryptedSharedPreferences: true)`. `MainActivity.kt:23,93-102` enforces `WindowManager.LayoutParams.FLAG_SECURE` globally from `onCreate` and registers Android 14 `ScreenCaptureCallback`. `AppDelegate.swift:81-118` observes `UIScreen.capturedDidChangeNotification` / `userDidTakeScreenshotNotification` and applies a `UIVisualEffectView` privacy blur in `applicationWillResignActive`.
- **Weaknesses:**
  1. **Cleartext & User-CA Trust (`SEC-M5-12`):** `AndroidManifest.xml:10` sets `android:usesCleartextTraffic="true"` and `network_security_config.xml:3-8` sets `<base-config cleartextTrafficPermitted="true">` with `<certificates src="user" />`.
  2. **Shared Client Key & Hardcoded Platform Header (`SEC-M5-07`):** `dio_client.dart:29-30,64` embeds `APP_API_KEY` via `--dart-define` (extractable from compiled mobile binaries) and hardcodes `X-Client-Platform: android` even on iOS/Desktop targets.
  3. **Token in SSE Query String (`SEC-M5-16`):** `realtime_service.dart:90` appends `?token=$token` despite also setting the `Authorization` header on line 98.
  4. **Native Screen-Security Gaps (Informational / Hardening):** `MainActivity.kt:44` hardcodes `isScreenRecordingActive` to `false`, and `AppDelegate.swift:35-44` treats `enableSecureMode`/`disableSecureMode` as no-ops (relying on capture detection + app-switcher blur rather than `UITextField.isSecureTextEntry` view protection). Non-sensitive `companies` and `news_posts` caches reside in plain `SharedPreferences` (`realtime_service.dart:42-46`).

---

## 4. Confirmed Security Findings Register (`SEC-M5-*`)

| Draft ID | Priority | OWASP 2025 | Title | Primary File & Lines |
|---|---|---|---|---|
| `SEC-M5-01` | P0 | A01 / A07 | Unauthenticated role escalation in `/api/auth/signup` | `auth.service.js:23-74`, `auth.repository.js:87-105` |
| `SEC-M5-02` | P0 | A02 | Custom Helmet CSP & headers dropped (`helmetOptions` mismatch) + unsafe CSP directives | `src/app.js:10,25`, `src/config/security.js:3-23` |
| `SEC-M5-03` | P0 | A07 / A04 / A02 | Hardcoded fallback `JWT_SECRET` & `ADMIN_PASSWORD` + email-less admin login | `src/config/env.js:12,18-19`, `auth.service.js:141-214`, `init.js:469-481` |
| `SEC-M5-04` | P0 | A01 | Authorization & premium-content bypass via unscoped `cacheResponse` | `cache.middleware.js:14-48`, `api.routes.js:51,54,61,86` |
| `SEC-M5-05` | P0 | A05 | SQL injection via unvalidated `where_*`, `orderBy`, `orderDir` query params | `queryBuilder.js:144-207`, `modules.repository.js:234-255` |
| `SEC-M5-06` | P0 | A07 | Google OAuth `aud`, `iss`, and `email_verified` claims unvalidated | `auth.service.js:253-286` |
| `SEC-M5-07` | P1 | A01 / A07 | Device-limit bypass via default `"app"` platform fallback & spoofable headers | `platform.middleware.js:46-64`, `auth.controller.js:20-31,67-78` |
| `SEC-M5-08` | P1 | A01 | Missing role & ownership guards across `/api/*` (IDOR, CM privilege boundary, `/scores`) | `api.routes.js:37,59,92,94,117,127,130,139`, `users.service.js:12-95`, `misc.service.js:158-177` |
| `SEC-M5-09` | P1 | A01 / A06 | Revision test pre-leaks answers & trusts client-submitted `score` | `revision.controller.js:433-534` |
| `SEC-M5-10` | P1 | A05 | Stored/indirect XSS via unsanitized SVG & `securityLevel: "loose"` Mermaid + prompt injection | `SvgDiagram.jsx:135-141`, `MathText.jsx:7-11,35-38`, `parser.service.js:90` |
| `SEC-M5-11` | P1 | A06 / A02 | Conditional upload validation bypass, untrusted extension & missing `multer` filter | `storage.routes.js:15-64`, `storage.service.js:41-70`, `app.js:58` |
| `SEC-M5-12` | P1 | A04 / A02 | Android global cleartext traffic & user-installed CA trust enabled | `AndroidManifest.xml:10`, `network_security_config.xml:3-14` |
| `SEC-M5-13` | P1 | A04 | PostgreSQL TLS certificate verification disabled (`rejectUnauthorized: false`) | `src/config/database.js:13-15,31-33` |
| `SEC-M5-14` | P1 | A07 / A09 | Plaintext OTPs, timing-unsafe comparison, prod console OTP logging & email enumeration | `otp.service.js:44-127`, `email.service.js:109-119,235-245`, `auth.service.js:351-355` |
| `SEC-M5-15` | P2 | A02 | Permissive CORS (`localhost` in prod, header reflection, `*` + SSE `*` override) | `src/config/cors.js:52-76`, `realtime.service.js:53` |
| `SEC-M5-16` | P2 | A04 / A07 / A10 | JWT transmitted in SSE query string & unbounded SSE client connections | `realtime.js:21`, `realtime_service.dart:90`, `realtime.service.js:24-75` |
| `SEC-M5-17` | P2 | A02 | Missing security headers in Vercel frontend config | `hire_grid/vercel.json:1-37` |
| `SEC-M5-18` | P2 | A07 | 7-day JWTs in `localStorage` without server-side logout/revocation or algorithm pinning | `api.js:163`, `env.js:13`, `auth.middleware.js:27` |
| `SEC-M5-19` | P2 | A02 / A10 | Missing rate limits on `/parse-mcq` & `/storage/*`, `NODE_ENV=development` default & raw 500 errors | `api.routes.js:37`, `storage.routes.js:44`, `env.js:5`, `error.middleware.js:18` |
| `SEC-M5-20` | P2 | A03 | Unused client `@google/genai` dep, static Firebase config, fallback CI URL & unverified live advisory DB | `hire_grid/package.json:16`, `firebase-applet-config.json`, `keep_alive.yml:16` |

---

### Detailed Findings (Mechanics, Impact & Defensive Remediation)

#### `SEC-M5-01` — Unauthenticated Role Escalation in `/api/auth/signup`
- **Priority:** `P0` | **OWASP 2025:** `A01 Broken Access Control` / `A07 Authentication Failures`
- **Location:** `hire_grid_backend/src/modules/auth/auth.routes.js:8`, `hire_grid_backend/src/modules/auth/auth.service.js:23-74`, `hire_grid_backend/src/modules/auth/auth.repository.js:76-105`
- **Observed Evidence:** `auth.service.js:23` destructures `{ name, email, password, role = "student", ... }` from `req.body`. Lines 28-36 branch on `role`: `"student"` inserts into `users`, `"content_manager"` inserts into `content_managers`, and any other value inserts into `admin_users` via `createAdmin()`, followed by `this.generateToken(user)` returning a signed JWT with that `role`.
- **Vulnerability Mechanics & Impact:** Any unauthenticated actor registering via the public signup endpoint can supply a privileged `role` string and immediately obtain a valid Super Admin or Content Manager JWT, gaining full administrative control over users, payments, settings (UPI/QR), and content.
- **Defensive Remediation:** Remove `role` from public `signup` input destructuring and hardcode `role = "student"` inside `AuthService.signup`. Restrict creation of `admin` and `content_manager` accounts exclusively to `POST /api/admin_users` guarded by `authorize("admin")`.

#### `SEC-M5-02` — Custom Helmet CSP & Headers Dropped + Unsafe Directives
- **Priority:** `P0` | **OWASP 2025:** `A02 Security Misconfiguration`
- **Location:** `hire_grid_backend/src/app.js:10,25`, `hire_grid_backend/src/config/security.js:3-23`, `hire_grid_backend/src/config/index.js:4,49`
- **Observed Evidence:** `src/app.js:10` imports `{ helmetOptions } = require("./config/security")` and calls `app.use(helmet(helmetOptions))` at line 25. `src/config/security.js:21-23` exports only `{ helmetConfig }`, so `helmetOptions` evaluates to `undefined`. Even in `security.js:7-8`, `scriptSrc` includes `'unsafe-inline'` and `'unsafe-eval'`.
- **Vulnerability Mechanics & Impact:** Passing `undefined` to `helmet()` silently discards the custom CSP (`frameAncestors: ["'none'"]`, `objectSrc: ["'none'"]`, `connectSrc`, `imgSrc`, `fontSrc`) and `crossOriginResourcePolicy`, falling back to Helmet defaults (which allow `'unsafe-inline'` scripts or omit application-specific restrictions).
- **Defensive Remediation:** Export `helmetOptions` from `security.js` (or import `helmetConfig` from `./config` in `app.js`), remove `'unsafe-inline'` and `'unsafe-eval'` from `scriptSrc`, and verify emitted headers via automated integration tests.

#### `SEC-M5-03` — Hardcoded Fallback `JWT_SECRET` & `ADMIN_PASSWORD` + Email-less Admin Login
- **Priority:** `P0` | **OWASP 2025:** `A07 Authentication Failures` / `A04 Cryptographic Failures` / `A02 Security Misconfiguration`
- **Location:** `hire_grid_backend/src/config/env.js:10,12,18-19`, `hire_grid_backend/src/middlewares/auth.middleware.js:6-10`, `hire_grid_backend/src/modules/auth/auth.service.js:13-20,141-214`, `hire_grid_backend/src/database/init.js:469-481`
- **Observed Evidence:** `env.js:12` assigns a hardcoded fallback string when `process.env.JWT_SECRET` is missing, rendering `if (!JWT_SECRET)` in `auth.middleware.js:7` and `auth.service.js:14` dead code. `env.js:18-19` also defines hardcoded fallback strings for `ADMIN_EMAIL` and `ADMIN_PASSWORD` (seeded by `init.js:471-480`). `auth.service.js:162,206` permits any admin login when `password === config.admin.password` (timing-unsafe `===`) and iterates all admins without requiring an email when `isAdminLogin: true` (`lines 148-170`).
- **Vulnerability Mechanics & Impact:** Missing `JWT_SECRET` in any deployment allows anyone reading the repository to forge arbitrary `admin` JWTs. Hardcoded default admin credentials and an email-less master password fallback enable trivial compromise of Super Admin accounts.
- **Defensive Remediation:** Remove all hardcoded secret/password fallbacks from `env.js` and `auth.service.js`. Fail closed on server startup if `JWT_SECRET` is missing or under 32 random bytes. Require explicit email + per-admin `bcrypt` password verification for all admin logins, and remove the `init.js` default-password seeding in favor of an explicit CLI/one-time bootstrap script.

#### `SEC-M5-04` — Authorization & Premium Content Bypass via Unscoped `cacheResponse`
- **Priority:** `P0` | **OWASP 2025:** `A01 Broken Access Control`
- **Location:** `hire_grid_backend/src/middlewares/cache.middleware.js:14-48`, `hire_grid_backend/src/routes/api.routes.js:51,54,61,86`, `hire_grid_backend/src/modules/modules/modules.service.js:34-97`
- **Observed Evidence:** `getCacheKey` (`cache.middleware.js:14-21`) constructs keys using only `platform`, `roleGroup` (`"admin"` vs `"student"`), and `url`. `api.routes.js:54` attaches `cacheResponse(60000)` before `modulesController.getModuleQuestions`, and lines 51, 61, 86 attach `cacheResponse(30000)` to `/modules`, `/companies`, and `/hierarchy-nodes`.
- **Vulnerability Mechanics & Impact:** When an entitled/completed student fetches `GET /api/modules/:id/questions`, `modulesService.getModuleQuestions` returns `200 OK` (including `correctAnswerIndex` if that student previously completed the module). `cacheResponse` stores and serves that cached payload to *any* subsequent student—including unsubscribed free students or students from restricted branches—for 60 seconds, completely bypassing `verifyUserItemAccess` and `verifyBranchAccess`. Similarly, branch-filtered listings on `/modules`, `/companies`, and `/hierarchy-nodes` leak across student branches.
- **Defensive Remediation:** Remove `cacheResponse` from user-entitlement-gated and branch-scoped routes (`/modules/:id/questions`, `/modules`, `/companies`, `/hierarchy-nodes`), or perform authorization checks before cache lookup and include `userId` / `branchId` / `includeCorrectAnswers` in cache keys.

#### `SEC-M5-05` — SQL Injection via Unvalidated `where_*`, `orderBy`, and `orderDir` Parameters
- **Priority:** `P0` | **OWASP 2025:** `A05 Injection`
- **Location:** `hire_grid_backend/src/utils/queryBuilder.js:144-207`, `hire_grid_backend/src/modules/modules/modules.repository.js:234-255`
- **Observed Evidence:** In `queryBuilder.js:148-169`, every query key starting with `where_` strips the prefix (`field`) and interpolates `${dbField} ${sqlOp} $${paramIndex++}` into SQL. At lines 197-206, `reqQuery.orderBy` and `reqQuery.orderDir` are concatenated into `ORDER BY ${dbField} ${dir}`. `ModulesRepository.getQuestionsAdmin` (`modules.repository.js:234-249`) repeats the identical unvalidated `q.${colName}` interpolation.
- **Vulnerability Mechanics & Impact:** Because column identifiers and `ORDER BY` clauses cannot be bound as PostgreSQL parameters, unvalidated interpolation lets any authenticated user inject arbitrary SQL expressions or subqueries into `WHERE`/`ORDER BY` clauses on `/modules`, `/companies`, `/hierarchy-nodes`, `/plans`, `/users`, `/feedbacks`, and `/admin/questions`, risking unauthorized database reads or denial of service.
- **Defensive Remediation:** Replace dynamic field interpolation in both `queryBuilder.js` and `modules.repository.js` with strict per-table column allowlists (mapping allowed API names to fixed SQL column names) and restrict `orderDir` strictly to `"ASC"` or `"DESC"`, throwing `ApiError(400, ...)` on any unknown field or direction.

#### `SEC-M5-06` — Google OAuth `aud`, `iss`, and `email_verified` Claims Unvalidated
- **Priority:** `P0` | **OWASP 2025:** `A07 Authentication Failures`
- **Location:** `hire_grid_backend/src/modules/auth/auth.service.js:253-286`
- **Observed Evidence:** `googleLogin` sends `credential` unencoded to `https://oauth2.googleapis.com/tokeninfo?id_token=${credential}` and checks only `if (!email || !googleId)`. It never checks `payload.aud`, `payload.iss`, or `payload.email_verified`, and auto-links matching local accounts via `linkGoogleAccount` (lines 274-279).
- **Vulnerability Mechanics & Impact:** Any valid Google ID token minted for *any* third-party Google OAuth client (or with an unverified email claim) is accepted as valid authentication for HireGridX and automatically links to an existing user with the same email, allowing account takeover (Confused Deputy).
- **Defensive Remediation:** Verify Google ID tokens server-side using `google-auth-library` (`OAuth2Client.verifyIdToken`) with `audience` pinned to configured Google Client ID(s), enforce `payload.email_verified === true` and `iss` in `["accounts.google.com", "https://accounts.google.com"]`, and require explicit user confirmation before linking an unlinked local password account.

#### `SEC-M5-07` — Device-Limit Bypass via Default `"app"` Fallback & Spoofable Headers
- **Priority:** `P1` | **OWASP 2025:** `A01 Broken Access Control` / `A07 Authentication Failures`
- **Location:** `hire_grid_backend/src/middlewares/platform.middleware.js:46-64`, `hire_grid_backend/src/modules/auth/auth.controller.js:20-31,67-78`, `hire_grid_backend/src/modules/auth/auth.service.js:211-225,297-311`, `HireGridX/lib/core/network/dio_client.dart:29-30,64`
- **Observed Evidence:** `platform.middleware.js:46` defaults `req.platform` to `"app"` when `x-platform` is absent, while `req.isTrustedApp` requires matching `APP_API_KEY` via `timingSafeEqual`. However, `auth.controller.js:20-29,67-76` overrides that check by setting `isApp = req.platform === "app" || req.headers?.["x-platform"]?.trim()?.toLowerCase() === "app" || req.headers?.["x-requested-with"] === "com.hiregridx.app" || ... || req.isTrustedApp === true` and passing `isTrustedApp: isApp`. On mobile, `dio_client.dart:29-30` sends a static `--dart-define=APP_API_KEY` and hardcodes `X-Client-Platform: android`.
- **Vulnerability Mechanics & Impact:** Any browser or script omitting `x-platform` (defaulting to `"app"`) or sending spoofable headers (`x-platform: app`, `x-client-platform: android`) completely bypasses student `max_devices` enforcement. Furthermore, static client-embedded API keys in mobile apps are extractable via reverse engineering.
- **Defensive Remediation:** In `auth.controller.js`, rely exclusively on `req.isTrustedApp === true` (never `req.platform === "app"` or unverified headers) if app exemption is required, or remove static `APP_API_KEY` exemptions in favor of Play Integrity / Apple App Attest verification and server-side session limits. Fix `dio_client.dart` to report the actual runtime OS (`Platform.isIOS` vs `Platform.isAndroid`).

#### `SEC-M5-08` — Missing Role & Ownership Authorization Guards across `/api/*`
- **Priority:** `P1` | **OWASP 2025:** `A01 Broken Access Control`
- **Location:** `hire_grid_backend/src/routes/api.routes.js:37,59,92,94,117,127,130,139`, `hire_grid_backend/src/modules/users/users.service.js:12-95,117-130`, `hire_grid_backend/src/modules/misc/misc.service.js:158-177`, `hire_grid_backend/src/modules/plans/plans.service.js:258-281`, `hire_grid_backend/src/modules/exam-attempts/exam-attempts.service.js:455-516`
- **Observed Evidence:**
  1. `GET /api/users/:id` lacks role/ownership checks (`users.service.js:12-18`), returning email, branch, device IDs, scores, and access grants of any user or admin.
  2. `GET /api/purchases` lacks `authorize("admin")` and returns all users' `purchases` rows (`misc.service.js:167-177`).
  3. `POST /api/gate/branches` and `POST /api/gate/papers` lack `authorize("admin", "content_manager")` (`api.routes.js:92,94`).
  4. `POST /api/parse-mcq` lacks `authorize("admin", "content_manager")` (`api.routes.js:37`).
  5. `POST /api/scores` (`exam-attempts.service.js:455-516`) grades modules directly without `verifyUserItemAccess` or `checkItemPlatformAccess`.
  6. `PUT /api/users/:id` (`users.service.js:24-95`) permits `content_manager` to alter `hasFullPremium`, `activePlanId`, `planExpiry`, `granted*Access`, and `maxDevices`, and traverses dotted keys (`parentKey.childKey`) without prototype-safe allowlists.
  7. `POST /api/payment-requests`, `/access-requests`, `/device-requests` accept `req.body.userId` and `req.body.status`.
- **Vulnerability Mechanics & Impact:** Authenticated students can enumerate all user profiles and purchases (PII exposure), corrupt GATE catalog tables, incur unbounded Gemini API charges, earn XP/scores on locked premium modules, and forge payment/device requests for arbitrary users; Content Managers can elevate students to full premium bypassing Super Admin payment controls.
- **Defensive Remediation:** Add `authorize("admin", "content_manager")` to `/parse-mcq`, `/gate/*`, and content mutation routes; enforce `id === req.user.id || role === 'admin'` on `GET /users/:id`; restrict `GET /purchases` (or scope `WHERE user_id = $1` for students) and premium/device fields in `updateUser` to `admin` only; disallow `__proto__`/`constructor`/`prototype` keys; force server-side `req.user.id` and `status = 'pending'` on request creation; gate or retire `POST /api/scores`.

#### `SEC-M5-09` — Revision Test Answer Leakage & Client-Trusted Score Tampering
- **Priority:** `P1` | **OWASP 2025:** `A01 Broken Access Control` / `A06 Insecure Design`
- **Location:** `hire_grid_backend/src/modules/revision/revision.controller.js:433-534`
- **Observed Evidence:** `startRevisionTest` (`lines 445-457`) includes `correctOption`, `correctAnswerIndex`, and `explanation` in every question returned to the student. `submitRevisionTest` (`lines 465-490`) inserts `req.body.score` directly into `user_revision_attempts` without computing correctness server-side.
- **Vulnerability Mechanics & Impact:** Any student starting a revision test immediately receives all answers in the API response and can submit an arbitrary fabricated `score` directly to `/api/revisions/submit`.
- **Defensive Remediation:** Omit `correctOption`, `correctAnswerIndex`, and `explanation` from `startRevisionTest`; persist the selected question IDs in a server-side active revision attempt and compute `score` server-side from submitted `answers` against `questions.correct_answer_index`.

#### `SEC-M5-10` — Stored/Indirect XSS via Unsanitized SVG & Loose Mermaid + Prompt Injection
- **Priority:** `P1` | **OWASP 2025:** `A05 Injection`
- **Location:** `hire_grid/src/components/common/SvgDiagram.jsx:135-141`, `hire_grid/src/components/common/MathText.jsx:7-11,35-38`, `hire_grid_backend/src/modules/parser/parser.service.js:90`
- **Observed Evidence:** `SvgDiagram.jsx:138` passes raw or base64-decoded SVG markup directly into `dangerouslySetInnerHTML={{ __html: content.data }}` without `DOMPurify.sanitize`. `MathText.jsx:9,36` sets Mermaid `securityLevel: "loose"` and renders SVG via `dangerouslySetInnerHTML` without DOMPurify. `parser.service.js:90` embeds unvalidated user `text` into the Gemini prompt that generates `svg_code`.
- **Vulnerability Mechanics & Impact:** Malicious SVG or Mermaid definitions (via direct module creation, compromised CM account, or prompt-injected AI output) execute arbitrary JavaScript in the browser origin, enabling theft of JWTs stored in `localStorage` (`SEC-M5-18`) and session hijacking across students and admins.
- **Defensive Remediation:** Sanitize all SVG strings with `DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } })` prior to `dangerouslySetInnerHTML` in both `SvgDiagram.jsx` and `MathText.jsx`, set Mermaid `securityLevel: "strict"`, and validate `svg_code` server-side before saving questions.

#### `SEC-M5-11` — File Upload Validation Bypass, Untrusted Extensions & Missing Multer Filter
- **Priority:** `P1` | **OWASP 2025:** `A06 Insecure Design` / `A02 Security Misconfiguration`
- **Location:** `hire_grid_backend/src/modules/storage/storage.routes.js:15-36,44-64`, `hire_grid_backend/src/services/storage.service.js:41-52,65-70`, `hire_grid_backend/src/app.js:58`
- **Observed Evidence:** `storage.routes.js:54-59` only calls `storageService.validateFile` when `fileSize` is supplied. `storage.service.js:66` uses `path.extname(fileName)` directly from user input. `multer` in `storage.routes.js:33-36` specifies a `5MB` limit without `fileFilter` or magic-byte checks, and `app.js:58` serves `/uploads` via `express.static`.
- **Vulnerability Mechanics & Impact:** Omitting `fileSize` on `/presigned-url` skips `fileType` validation, and supplying `.html` or `.svg` filenames allows uploading active web content served from `/uploads` (same API origin), creating stored XSS / phishing risks.
- **Defensive Remediation:** Require and validate both `fileType` and `fileSize` unconditionally; map validated MIME types to fixed safe extensions rather than trusting `fileName`; add a strict `multer` `fileFilter` plus magic-byte inspection; serve uploads from a separate non-cookie origin (R2) or with `X-Content-Type-Options: nosniff` and safe disposition headers.

#### `SEC-M5-12` — Android Global Cleartext Traffic & User-CA Trust Enabled
- **Priority:** `P1` | **OWASP 2025:** `A04 Cryptographic Failures` / `A02 Security Misconfiguration`
- **Location:** `HireGridX/android/app/src/main/AndroidManifest.xml:10`, `HireGridX/android/app/src/main/res/xml/network_security_config.xml:3-14`
- **Observed Evidence:** `AndroidManifest.xml:10` enables `android:usesCleartextTraffic="true"` and `network_security_config.xml:3-8` configures `<base-config cleartextTrafficPermitted="true">` with `<certificates src="user" />`.
- **Vulnerability Mechanics & Impact:** Any network request over HTTP (e.g., misconfigured `API_BASE_URL` or embedded URLs) transmits JWTs and PII unencrypted, while trusting user-installed CA certificates globally in release builds enables trivial TLS MITM interception.
- **Defensive Remediation:** Set `android:usesCleartextTraffic="false"` and `<base-config cleartextTrafficPermitted="false">` trusting only `<certificates src="system" />` in main/release config; move `localhost`/`10.0.2.2` cleartext overrides to `src/debug/res/xml/network_security_config.xml`.

#### `SEC-M5-13` — PostgreSQL TLS Certificate Verification Disabled
- **Priority:** `P1` | **OWASP 2025:** `A04 Cryptographic Failures`
- **Location:** `hire_grid_backend/src/config/database.js:13-15,31-33` (and legacy `hire_grid_backend/config/db.js:8-10,23`)
- **Observed Evidence:** Database `Pool` configuration unconditionally sets `ssl: { rejectUnauthorized: false }`.
- **Vulnerability Mechanics & Impact:** Disables server certificate chain and hostname validation on PostgreSQL/Neon connections, allowing active MITM interception of credentials, password hashes, and student data.
- **Defensive Remediation:** Configure `ssl: { rejectUnauthorized: true }` (supplying the CA certificate if required by the managed DB provider) in production environments.

#### `SEC-M5-14` — Plaintext OTPs, Timing-Unsafe Comparison, Prod Console Leakage & Email Enumeration
- **Priority:** `P1` | **OWASP 2025:** `A07 Authentication Failures` / `A09 Logging & Alerting`
- **Location:** `hire_grid_backend/src/services/otp.service.js:44-127`, `hire_grid_backend/src/services/email.service.js:109-119,235-245`, `hire_grid_backend/src/modules/auth/auth.service.js:351-355`, `hire_grid_backend/src/modules/auth/auth.repository.js:76-82`
- **Observed Evidence:** `otpService.saveOtp` / `verifyOtp` stores 6-digit codes in plaintext (`otps.otp`) and compares with `!==`. `email.service.js:113-116,239-242` logs raw OTP codes to `console.log` whenever SMTP fails, regardless of `NODE_ENV`. `auth.service.js:351-355` returns `"Email address not registered."` on `/verify-otp`, while `auth.repository.js:79` hardcodes `email_verified = TRUE` on signup.
- **Vulnerability Mechanics & Impact:** DB read access or log aggregation exposure leaks live OTPs; SMTP outages expose user OTPs in Render stdout logs; `/verify-otp` enables user email enumeration; unverified emails bypass verification at signup.
- **Defensive Remediation:** Hash all OTPs with `bcrypt` or HMAC-SHA256 + `timingSafeEqual`; disable OTP console fallback when `NODE_ENV === "production"`; return uniform verification failure messages; require OTP verification before marking `email_verified = TRUE`.

#### `SEC-M5-15` — Permissive CORS & SSE Wildcard Override
- **Priority:** `P2` | **OWASP 2025:** `A02 Security Misconfiguration`
- **Location:** `hire_grid_backend/src/config/cors.js:52-76`, `hire_grid_backend/src/services/realtime.service.js:53`
- **Observed Evidence:** `cors.js:52-69` permits `http://localhost:*` and `http://127.0.0.1:*` unconditionally (even in production), allows `"*"` alongside `credentials: true`, and reflects arbitrary `access-control-request-headers`. `realtime.service.js:53` hardcodes `"Access-Control-Allow-Origin": "*"`.
- **Vulnerability Mechanics & Impact:** Localhost apps running on a user's machine or misconfigured wildcard origins can make credentialed cross-origin requests; dynamic header reflection weakens preflight controls.
- **Defensive Remediation:** Allow `localhost`/`127.0.0.1` only when `env.NODE_ENV !== "production"`, enforce a static `allowedHeaders` list, reject `"*"` when `credentials: true`, and apply the central origin allowlist to SSE responses.

#### `SEC-M5-16` — JWT in SSE URL Query String & Unbounded SSE Connections
- **Priority:** `P2` | **OWASP 2025:** `A04 Cryptographic Failures` / `A07 Authentication Failures` / `A10 Exceptional Conditions`
- **Location:** `hire_grid/src/lib/realtime.js:21`, `HireGridX/lib/core/network/realtime_service.dart:90`, `hire_grid_backend/src/services/realtime.service.js:24-75`
- **Observed Evidence:** Web and mobile clients append `?token=<jwt>` to `/api/realtime/stream`. `realtime.service.js` places no per-user or global cap on `connectedClients`.
- **Vulnerability Mechanics & Impact:** Bearer JWTs in query parameters are recorded in proxy/access logs, browser history, and `Referer` headers; unbounded SSE sockets allow resource/memory exhaustion.
- **Defensive Remediation:** Remove `?token=` from mobile `realtime_service.dart` (already sends `Authorization` header); on web, issue short-lived single-use SSE stream tickets (`POST /api/realtime/ticket`) or use `fetch` streaming with `Authorization` header; enforce per-user and global SSE connection limits.

#### `SEC-M5-17` — Missing Security Headers on Vercel Frontend (`vercel.json`)
- **Priority:** `P2` | **OWASP 2025:** `A02 Security Misconfiguration`
- **Location:** `hire_grid/vercel.json:1-37`
- **Observed Evidence:** `vercel.json` defines `rewrites` and `Cache-Control` headers only, with no HSTS, CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, or `Permissions-Policy`.
- **Vulnerability Mechanics & Impact:** The production SPA served from Vercel lacks clickjacking (`frame-ancestors 'none'`), MIME-sniffing, and browser-level XSS/CSP defenses.
- **Defensive Remediation:** Add security headers in `hire_grid/vercel.json` under a `source: "/(.*)"` header rule.

#### `SEC-M5-18` — Long-Lived JWTs in `localStorage` Without Server-Side Revocation
- **Priority:** `P2` | **OWASP 2025:** `A07 Authentication Failures`
- **Location:** `hire_grid/src/lib/api.js:163,214`, `hire_grid/src/lib/authGuard.js:12`, `hire_grid_backend/src/config/env.js:13`, `hire_grid_backend/src/modules/auth/auth.service.js:13-20`, `hire_grid_backend/src/middlewares/auth.middleware.js:27`
- **Observed Evidence:** `JWT_EXPIRE` defaults to `"7d"`; web stores the token in `localStorage`; `jwt.verify(token, JWT_SECRET)` performs no algorithm pinning (`algorithms: ["HS256"]`) and no revocation/`token_version` validation; no `/auth/logout` endpoint exists.
- **Vulnerability Mechanics & Impact:** Any XSS (`SEC-M5-10`) can exfiltrate 7-day tokens from `localStorage`, and tokens remain valid after logout, password reset, or role downgrade until expiry.
- **Defensive Remediation:** Shorten access token TTL (15m) paired with `HttpOnly; Secure; SameSite=Lax` refresh cookies (web) / revocable refresh tokens (mobile), pin `algorithms: ["HS256"]`, and validate `token_version` on sensitive operations / implement `POST /api/auth/logout`.

#### `SEC-M5-19` — Missing Tight Rate Limits on AI/Storage Routes, Default `NODE_ENV=development` & Raw 500 Errors
- **Priority:** `P2` | **OWASP 2025:** `A02 Security Misconfiguration` / `A10 Exceptional Conditions`
- **Location:** `hire_grid_backend/src/routes/api.routes.js:37`, `hire_grid_backend/src/modules/storage/storage.routes.js:44`, `hire_grid_backend/src/config/env.js:5`, `hire_grid_backend/src/middlewares/error.middleware.js:18`, `users.controller.js:9`, `admin-users.controller.js:9`, `gate.controller.js:9`, `misc.controller.js:9`
- **Observed Evidence:** `/parse-mcq` and `/storage/*` lack `sensitiveActionRateLimiter`; `env.js:5` defaults `NODE_ENV` to `"development"` (triggering `stack` trace exposure in `error.middleware.js:18` if unset); multiple controllers bypass `next(err)` and return raw `err.message` on `500` responses.
- **Vulnerability Mechanics & Impact:** Enables AI quota/cost abuse on Gemini and R2/disk storage churn, plus internal PostgreSQL/stack-trace information disclosure on unhandled errors.
- **Defensive Remediation:** Apply per-user/IP `sensitiveActionRateLimiter` on `/parse-mcq` and `/storage/*`, route all controller catches through `next(err)`, sanitize 500 messages outside explicit local dev, and avoid exposing stack traces when `NODE_ENV` is unset.

#### `SEC-M5-20` — Unused Client Dependency, Static Firebase Config, Hardcoded CI Fallback URL & Unverified Advisory DB
- **Priority:** `P2` | **OWASP 2025:** `A03 Software Supply Chain Failures`
- **Location:** `hire_grid/package.json:16`, `hire_grid/firebase-applet-config.json:1-10`, `.github/workflows/keep_alive.yml:16`, `hire_grid_backend/package-lock.json`, `hire_grid/package-lock.json`, `HireGridX/pubspec.lock`
- **Observed Evidence:** `hire_grid/package.json` includes unused `@google/genai` (`^2.4.0`), `firebase-applet-config.json` commits static Firebase project/API-key configuration despite `src/firebase.js` acting purely as a REST shim, and `keep_alive.yml:16` hardcodes a fallback production URL when `secrets.BACKEND_URL` is empty. Lockfiles are present with integrity digests, but live `npm audit` / `flutter pub outdated` advisory DB checks are `NOT VERIFIED` (`403 Forbidden` on npm registry; Flutter SDK absent).
- **Vulnerability Mechanics & Impact:** Unnecessary client dependencies expand supply-chain attack surface and bundle weight; unverified dependencies risk shipping unpatched CVEs without CI audit gates.
- **Defensive Remediation:** Remove `@google/genai` from `hire_grid/package.json` and remove `firebase-applet-config.json` if deprecated; require `secrets.BACKEND_URL` / `vars.BACKEND_URL` without hardcoded fallback in `keep_alive.yml`; add `npm audit` / `flutter pub outdated` + Dependabot checks in CI.

---

## 5. Security Scorecard Contribution & Release Checklist

- **Security Domain Posture:** Heavily degraded by 6 `P0` critical flaws (`SEC-M5-01`–`SEC-M5-06`) and 8 `P1` high flaws (`SEC-M5-07`–`SEC-M5-14`).
- **Automated Advisory DB Lookup (`npm audit` / `dart pub`):** `NOT VERIFIED` (network `403` / missing local `node_modules` & Flutter SDK).
- **Runtime Penetration & Header Testing:** `NOT VERIFIED` (audit-only boundary; **independent live penetration testing required prior to production launch**).

### Pre-Launch Security Exit Criteria
1. All `P0` (`SEC-M5-01`–`SEC-M5-06`) and `P1` (`SEC-M5-07`–`SEC-M5-14`) findings fixed and covered by automated regression tests (`tests/rbac_security.test.js` + new auth/cache/SQLi/upload/revision tests).
2. `npm audit --audit-level=high` (backend + frontend) and `flutter pub outdated` executed cleanly in CI with zero unmitigated Critical/High CVEs.
3. Live staging headers, CORS, rate-limiting, R2 uploads, and mobile TLS pinning verified.
4. **Independent live penetration test** signed off as a mandatory release dependency prior to production launch.
