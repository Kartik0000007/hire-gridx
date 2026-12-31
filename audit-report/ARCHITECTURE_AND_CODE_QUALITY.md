# HireGrid_WebVersion — Architecture, Code Quality & Dependency Audit (`ARCHITECTURE_AND_CODE_QUALITY.md`)

**Audit Date:** 2026-12-28  
**Scope:** Full codebase architecture, directory layout, dependencies (`package.json` & `package-lock.json`), `oxlint`, `node --check`, and cross-platform consistency (`HireGridX` Flutter client vs Web/Backend).

---

## 1. Architecture Map (Implemented Reality vs Design)

```
+-------------------------------------------------------------------------+
| Clients                                                                 |
|  1) React 19 + Vite 8 + Tailwind v4 (hire_grid/)                        |
|     - Token in localStorage (HG-010)                                    |
|     - Calls REST API via src/lib/api.js + EventSource SSE (broken 401)  |
|     - STILL contains legacy Firebase Firestore SDK calls (src/firebase) |
|  2) Flutter Mobile App (HireGridX/)                                     |
|     - DioClient -> https://hiregrid-webversion.onrender.com/api         |
|     - Sends x-platform: app + x-app-key + JWT                           |
+------------------------------------+------------------------------------+
                                     | HTTPS JSON / SSE
                                     v
+-------------------------------------------------------------------------+
| Express 5 Backend (hire_grid_backend/src/)                              |
|  - CRASHES ON BOOT: src/database/init.js syntax error (HG-001)          |
|  - Active modular tree: src/modules/* + src/routes/api.routes.js        |
|  - Dead/stale legacy tree STILL in repo root:                           |
|      controllers/, routes/, middlewares/, services/, utils/, config/      |
|  - External integrations: PostgreSQL (pg / Neon), Razorpay, R2/S3,      |
|    Google Gemini (@google/genai), Gmail SMTP (nodemailer)               |
+-------------------------------------------------------------------------+
```

---

## 2. Dependency Inventory & Hygiene

### Frontend (`HireGrid_WebVersion/hire_grid/package.json` vs `package-lock.json`)
- **Runtime:** `react` (`^19.2.7` / `19.2.7`), `react-dom` (`19.2.7`), `react-router-dom` (`7.18.1`), `dompurify` (`3.4.12`), `mermaid` (`11.16.0`), `katex` (`0.17.0`), `react-markdown` (`10.1.0`), `remark-math` (`6.0.0`), `rehype-katex` (`7.0.1`), `recharts` (`3.9.2`), `lucide-react` (`0.546.0`), `motion` (`12.42.2`), `@dnd-kit/*`, `@google/genai` (`2.11.0`), **`razorpay` (`2.9.9` — misplaced Node.js server SDK)**.
- **Dev:** `vite` (`8.1.4`), `@vitejs/plugin-react` (`6.0.3`), `tailwindcss` (`4.3.2`), `@tailwindcss/vite` (`4.3.2`), `oxlint` (`1.73.0`).
- **Missing:** No test runner (`vitest` / `@testing-library/react` / `jest`) despite `web-ci.yml` invoking `npx jest`.

### Backend (`HireGrid_WebVersion/hire_grid_backend/package.json` vs `package-lock.json`)
- **Runtime:** `express` (`5.2.1`), `pg` (`8.22.0`), `bcrypt` (`6.0.0`), `jsonwebtoken` (`9.0.3`), `helmet` (`8.3.0`), `cors` (`2.8.6`), `express-rate-limit` (`8.6.2`), `compression` (`1.8.1`), `cookie-parser` (`1.4.7`), `multer` (`2.2.0`), `nodemailer` (`9.0.3`), `razorpay` (`2.9.9`), `@aws-sdk/client-s3` & `s3-request-presigner` (`3.1116.0`), `@google/genai` (`3.12.0`), `dotenv` (`17.4.2`), `dotenv-expand` (`12.0.3`).
- **Dev:** `jest` (`29.7.0`), `supertest` (`7.3.2`) — **completely unused** by `tests/*.js`!

---

## 3. Architecture & Code Quality Findings

### Finding ID: HG-033

**Title:** Dual Coexisting Backend Architectures (Legacy Root Folders vs `src/modules/`)  
**Category:** Architecture / Maintainability  
**Severity:** P2  
**Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/hire_grid_backend/` (`controllers/`, `routes/`, `middlewares/`, `services/`, `utils/`, `config/`) vs `src/`  
**Evidence:** Inventory shows 18 legacy JS files in root `controllers/` (5), `routes/` (4), `middlewares/` (2), `services/` (2), `utils/` (4), `config/` (1) alongside 88 modular files in `src/`.  
**Problem:** Duplicate implementations diverge (e.g. security fixes applied to `src/` are missing in legacy files or vice versa), inflating cognitive overhead and onboarding mistakes.  
**Recommended solution:** Archive or remove all unused root legacy folders once verified no active import references them.

---

### Finding ID: HG-034

**Title:** Lack of Declarative Schema Validation & Inconsistent API Error/Response Envelopes  
**Category:** Code Quality / Backend  
**Severity:** P2  
**Confidence:** Confirmed  
**Affected file:** `hire_grid_backend/src/modules/*/*.controller.js`, `src/utils/ApiError.js`, `src/utils/ApiResponse.js`  
**Problem:** Controllers rely on ad-hoc `if (!field)` checks instead of schema validation (`zod` or `joi`), leaving endpoints vulnerable to type confusion (`req.body.status`, missing numeric range checks, null fields) and inconsistent status codes/shapes (`{ error }` vs `{ message }` vs `{ success, data }`).  
**Recommended solution:** Introduce centralized `zod` validation middleware per route and enforce `ApiResponse` / `ApiError` uniformly via Express 5 error middleware.

---

### Finding ID: HG-039

**Title:** Cross-Platform Mobile Client Contract Mismatch (`HireGridX` vs `hire_grid_backend`)  
**Category:** Architecture / Cross-Module Consistency  
**Severity:** P2  
**Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/HireGridX/lib/core/network/dio_client.dart:24-29`, `api_config.dart:8`, `hire_grid_backend/src/modules/auth/auth.service.js:284`  
**Evidence:** `DioClient` hardcodes `baseUrlProd = 'https://hiregrid-webversion.onrender.com/api'` and injects `x-platform: app` and `x-app-key` (`APP_API_KEY`). However, backend `googleLogin` (`auth.service.js:284`) skips validating `x-app-key` whenever `platform === "app"` is passed, weakening the mobile trust boundary that `HireGridX` expects.  
**Recommended solution:** Enforce `req.isTrustedApp === true` (requiring valid `x-app-key`) on device-limit bypasses and extract shared platform API contracts into versioned OpenAPI schemas.

---

### Finding ID: HG-042

**Title:** 195 `oxlint` Code Quality Warnings (174 Unused Variables, 15 Hook Deps, 4 Fast-Refresh, 2 Escapes)  
**Category:** Code Quality  
**Severity:** P3  
**Confidence:** Confirmed (`npx oxlint src` output)  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/**` (multiple files including `PlatformSelector.jsx`, `AdminExamsTab.jsx`, `MathText.jsx`, `StudentDashboard.jsx`)  
**Problem:** Heavy accumulation of unused imports (`useState`, `CheckCircle`, `Clock`, `Layers`), unused catch params, and Fast-Refresh warnings hurts maintainability and masks real bugs among noise.  
**Recommended solution:** Clean unused declarations and enforce zero-warning `oxlint --deny-warnings` in Web CI.

---

### Finding ID: HG-043 & HG-045 & HG-047

**Title:** Inconsistent Naming (`HireGrid`/`HireGridX`), Tracked Utility Scripts & Duplicate Theme Variables  
**Category:** Code Quality / Repo Hygiene  
**Severity:** P3  
**Confidence:** Confirmed  
**Affected file:** `index.html`, `README.md`, `AuthBrand.jsx`, `DashboardLoader.jsx`, `hire_grid_backend/scripts/`, `src/index.css:98-120`  
**Evidence:** Brand toggles randomly between `HireGrid`, `Hire_Grid`, `HireGridX`, and `Engineering Command Center`; destructive/diagnostic scripts (`drop_useless_tables.js`, `test_direct_login.js`) reside in `scripts/`; and `index.css:98-120` maps emerald, teal, and blue palette tokens to identical hex `#14532D`.  
**Recommended solution:** Standardize brand terminology, isolate ops/diagnostic scripts with explicit dry-run guards, and split custom brand tokens from default Tailwind color scales.
