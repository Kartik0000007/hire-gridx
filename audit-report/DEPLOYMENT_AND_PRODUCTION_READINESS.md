# HireGrid_WebVersion — Deployment, DevOps & Production Readiness Audit (`DEPLOYMENT_AND_PRODUCTION_READINESS.md`)

**Audit Date:** 2026-12-28  
**Scope:** Vercel frontend configs, Render/Node backend configs, GitHub Actions CI/CD workflows, environment templates, backup/DR, monitoring, and privacy/legal readiness.

---

## 1. Release Blockers Summary

**VERDICT: DO NOT DEPLOY TO PRODUCTION.**  
The repository currently cannot build its frontend bundle (`HG-002`), cannot boot its backend server (`HG-001`), ships invalid root deployment/build configs (`HG-011`), routes live local frontend requests to a placeholder URL (`HG-010`), and disables every CI safety check (`HG-011`).

---

## 2. DevOps, CI/CD & Configuration Findings

### Finding ID: HG-011

**Title:** Invalid Root `vercel.json`, Duplicate `build` Key in Root `vite.config.js` & Non-Blocking CI Pipelines  
**Category:** DevOps | **Severity:** P0 | **Confidence:** Confirmed  
**Affected file:**  
- `vercel.json:1-79` (workspace root)  
- `vite.config.js:67, 105` (workspace root)  
- `.github/workflows/backend-ci.yml:1-102`, `web-ci.yml:1-59`, `mobile-ci.yml:1-39`  
- `HireGrid_WebVersion/.github/workflows/keep_alive.yml:1-25`  
**Evidence:**  
1. Root `vercel.json` is **invalid JSON**: contains `//` JavaScript comments, ternary `process.env.NODE_ENV === "production"` expressions, and invalid camelCase CSP directive `frameAncestors`. (Meanwhile `HireGrid_WebVersion/hire_grid/vercel.json` is valid JSON for SPA rewrites & cache headers, but adds zero security headers.)  
2. Root `vite.config.js` declares `build:` twice (lines `67` and `105`), causing the second `build` object to silently overwrite `rollupOptions` on line `67`, and aliases `@student`/`@admin` paths that don't match `HireGrid_WebVersion/hire_grid/src/`.  
3. CI workflows in root `.github/workflows/` execute `cd hire_grid` and `cd hire_grid_backend` rather than `HireGrid_WebVersion/...` (while `HireGrid_WebVersion/.github/workflows/` only contains `keep_alive.yml`!). Worse, every CI check appends `|| echo "..."`, **passing green builds even when syntax errors, build failures, missing `jest`, or high CVEs occur**. Additionally, `web-ci.yml:26` executes `npx vite preview --host` synchronously without timeout, which hangs CI jobs until killed!  
**Recommended solution:** Remove orphaned workspace-root `vercel.json`/`vite.config.js` (or align repo root), move security headers into valid JSON inside `HireGrid_WebVersion/hire_grid/vercel.json`, put real CI workflows under `HireGrid_WebVersion/.github/workflows/` with correct paths, remove all `|| echo` masks, and remove blocking `vite preview --host` from CI.

---

### Finding ID: HG-010 (Environment Configuration Aspect)

**Title:** Active Frontend Environment Points to Placeholder `your-backend-domain.onrender.com`  
**Category:** DevOps / Configuration | **Severity:** P0 | **Confidence:** Confirmed (Live Playwright network trace)  
**Affected file:** `HireGrid_WebVersion/hire_grid/.env` (runtime verified via Playwright without reading `.env` contents), `.env.example`  
**Evidence:** Opening `http://localhost:5184/` in Chromium triggered repeated `net::ERR_NAME_NOT_RESOLVED` console errors fetching `https://your-backend-domain.onrender.com/health` and `https://your-backend-domain.onrender.com/api/branches/active`.  
**Recommended solution:** Add a startup/build env validation script failing builds if `VITE_API_URL` matches placeholder strings (`your-backend-domain`, `example.com`) or lacks HTTPS in production mode.

---

### Finding ID: HG-025 (Infrastructure & Storage Readiness)

**Title:** Ephemeral `STORAGE_PROVIDER=local` Default, No Structured Logging/Monitoring & Unverified DR  
**Category:** DevOps / Security | **Severity:** P1 | **Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/hire_grid_backend/.env.example:38`, `scripts/backup.sh`, `src/config/env.js`  
**Evidence:** `.env.example` defaults `STORAGE_PROVIDER=local` (which wipes uploaded diagrams/images on Render container redeploys/sleeps). `env.js` allows production boot without enforcing `STORAGE_PROVIDER=s3` or alerting when `RAZORPAY_MODE=test`. No APM, Sentry error tracking, or structured JSON log shipping is configured.  
**Recommended solution:** Enforce `STORAGE_PROVIDER=s3` (Cloudflare R2) when `NODE_ENV=production`, add structured JSON logging + Sentry/OpenTelemetry + uptime alerting, and store secrets exclusively in Vercel/Render secret managers.

---

### Finding ID: HG-029 (Privacy & Legal Readiness)

**Title:** Missing Privacy Policy, Terms & Conditions, Consent Notices & User Data Deletion Controls  
**Category:** Privacy / Legal Readiness | **Severity:** P1 | **Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/App.jsx`, `StudentAuth.jsx`, `StudentProfileView.jsx`, backend user endpoints  
**Evidence:** Public auth pages and authenticated student portals contain no Privacy Policy page, Terms of Service, cookie/`localStorage` disclosure, or self-service account deletion / data export workflow, despite collecting student emails, academic details, college/university names, Google OAuth profiles, and Razorpay billing records.  
**Note:** Formal GDPR / India DPDP Act compliance determinations require qualified legal counsel review; technically, public legal routes, explicit signup consent checkboxes, and cascaded account-deletion APIs are currently missing.
