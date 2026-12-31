# 15 — Evidence-Based Project Scorecard

**Repository:** `HireGrid_WebVersion/` (`hire_grid/`, `hire_grid_backend/`, `HireGridX/`, `.github/`)  
**Audit Date:** 2026-12-26  
**Weighted Static & Offline-Verified Score:** **`39.5 / 100`** (`NOT READY FOR PRODUCTION`)  
**Runtime / Live Verification Overall:** **`NOT VERIFIED`** *(No `node_modules`, no `dist/`, no local/live PostgreSQL instance, no Flutter/Dart SDK, npm registry `403 Forbidden`, strict audit-only mode)*

---

## 1. Explicit 0–100 Scoring Rubric

Scores are anchored strictly to observed code, schema, configuration, and executed non-destructive checks in `14-issue-register.md` (`100` canonical issues: `19 P0`, `43 P1`, `36 P2`, `2 P3`). Any sub-dimension requiring unexecuted build/runtime/browser/DB tooling is explicitly marked `NOT VERIFIED` rather than estimated.

| Band | Label | Criteria |
|---|---|---|
| `90–100` | **Production Exemplary** | Zero `P0`/`P1` issues; high automated test coverage; verified runtime security, performance, and accessibility gates. |
| `75–89` | **Production Ready (Minor Polish)** | Zero `P0` issues; isolated `P1`/`P2` backlog with clear workarounds; core workflows & CI gates verified. |
| `55–74` | **Beta / Staging Candidate** | Zero unmitigated `P0` security/data-loss blockers; core journeys functional with known `P1`/`P2` gaps. |
| `35–54` | **Pre-Beta / Heavy Remediation Required** | Multiple `P0` or widespread `P1` defects across auth, payments, exams, data integrity, or UI; weak automated testing. |
| `0–34` | **Critical Blocker State** | Systemic `P0` security/integrity failures, disabled controls, or near-zero verification gates. |

---

## 2. Domain-by-Domain Scorecard Table

| # | Audit Domain | Weight | Static / Verified Score | Runtime / Tool Sub-Dimension | Key Evidence & Canonical Issue Drivers |
|---|---|---|---|---|---|
| 1 | **Security & Vulnerability Posture** (`18`) | `18%` | **`22 / 100`** | `NOT VERIFIED` (`npm audit`, `flutter pub outdated`, live headers/TLS, pen test) | **8 `P0`**, 6 `P1`, 6 `P2`. Critical failures: public signup `role: "admin"` (`SEC-001`), ignored `helmetOptions` CSP (`SEC-002`), hardcoded `JWT_SECRET`/admin fallbacks (`SEC-003`), unscoped `cacheResponse` bypassing paywall/answers (`SEC-004`), SQL identifier injection (`SEC-005`), unverified Google `aud`/`iss` (`SEC-006`), device-limit bypass (`SEC-007`), missing RBAC/IDOR guards (`SEC-008`). |
| 2 | **Functional Completeness & User Journeys** (`04`) | `14%` | **`42 / 100`** | `NOT VERIFIED` (live E2E flows across Web, Mobile & DB) | **2 `P0`**, 9 `P1`, 1 `P2`. Happy-path web module exams work, but payment approval grants nothing & mobile checkout crashes `500`/`403` (`FUNC-001`), exam submit drops answers/score & `/review` leaks active answers (`FUNC-002`), forgot-password broken (`FUNC-003`), access requests crash (`FUNC-005`), mobile missions empty (`FUNC-006`), revision 404s (`FUNC-007`). |
| 3 | **Database & Data Integrity** (`07`) | `10%` | **`48 / 100`** | `NOT VERIFIED` (live Neon migrations, `EXPLAIN ANALYZE`, restore drill) | **2 `P0`**, 2 `P1`, 2 `P2`. 37 tables exist with partial indexes, but `leaderboard_job_runs.run_date DATE` rejects `_AM` strings & missing columns break features (`DATA-001`), `pool.query("BEGIN")` breaks transactions & missing `FOR UPDATE` locks (`DATA-002`), silent migration errors (`DATA-003`), 15+ tables lack FKs (`DATA-004`). |
| 4 | **Backend & API Quality** (`06`) | `10%` | **`45 / 100`** | `NOT VERIFIED` (live concurrency, `k6` load & error handling) | `118/119` `.js` files passed `node --check` (`k6-load-test.js` ESM/CJS fail). Dual `src/` vs legacy root trees spin up two `pg.Pool`s (`ARCH-001`), retry heuristic retries `"read"` errors (`ARCH-002`), `admin-users.repository.js` SQL typo (`FUNC-009`), SSE fails `401` on Web (`SEC-016`), `ApiResponse`/`asyncHandler` unused (`ARCH-003`). |
| 5 | **Frontend Engineering** (`05`) | `8%` | **`48 / 100`** | `NOT VERIFIED` (`oxlint`, `vite build`, `flutter analyze`) | `13/13` plain `.js` files passed `node --check`. Good route lazy-loading & `DioClient` deduplication offset by 2,677-line monoliths & nested `TreeNode` (`ARCH-004`), `keyup` listener & `AbortController` leaks (`FUNC-010`), broken `localStorage` cache invalidation (`FUNC-011`), `dangerouslySetInnerHTML` SVG XSS (`SEC-010`). |
| 6 | **QA & Testing** (`11`) | `8%` | **`24 / 100`** | `NOT VERIFIED` (`vite build`/`oxlint` blocked, 4 DB tests unrun, Flutter tests unrun) | **2 `P0`**, 1 `P1`, 3 `P2`. `cm_rbac_platform.test.js` passed `5/5` in isolated scratch, but `hire_grid` has `0` tests & `0` CI checks (`QA-001`), `npm test` runs unguarded DB-mutating scripts (`QA-002`), core auth/exam/payment/mission flows have `0%` coverage (`QA-003`), and `scripts/drop_useless_tables.js` is unguarded (`QA-006`). |
| 7 | **Performance** (`08`) | `6%` | **`48 / 100`** | `NOT VERIFIED` (Vite bundle size, Lighthouse/Core Web Vitals, `p95` latency, `k6`) | Compression, Neon `-pooler`, and route splitting exist, but `memoryCache` is unbounded (`PERF-001`), full `questions` scans + N+1 news loop (`PERF-002`), eager `mermaid`/`katex`/`recharts` & broken `manualChunks` (`PERF-003`), `459.29 KB` logo (`PERF-005`), 90s polling (`PERF-006`), mobile uncached images/duplicate logos (`PERF-007`). |
| 8 | **Architecture & Code Structure** (`01`) | `6%` | **`50 / 100`** | N/A (Static Architectural Review) | Clear 3-tier `hire_grid` / `hire_grid_backend` / `HireGridX` domain separation undermined by dual backend trees (`ARCH-001`), 400-line `firebase.js` polling shim (`ARCH-004`), unmounted Google OAuth (`ARCH-005`), dead stubs (`ARCH-003`), and client error/redirect quirks (`ARCH-006`). |
| 9 | **DevOps, Deployment & Ops** (`12`) | `5%` | **`40 / 100`** | `NOT VERIFIED` (live Render/Vercel/Neon pipeline & restore test) | Clean `/health` & `/ready` probes offset by 9 missing `.env.example` vars (`OPS-001`), mismatched `keep_alive.yml` fallback URL (`OPS-002`), zero CI build/test workflows (`OPS-003`), ephemeral Render local uploads (`OPS-004`), local-only `backup.sh` (`OPS-005`), `uncaughtException` continuation & 24/7 Neon wakeup (`OPS-006`). |
| 10 | **UI/UX & Visual Design** (`02`) | `5%` | **`48 / 100`** | `NOT VERIFIED` (live rendered pixels, animations, interactive states) | Sub-scores: UI Visual **`52 / 100`**, UX Flows **`44 / 100`**. **3 `P0`** (`UI-001` `@theme` color scale collapse, `UI-002` `#F1F5F9` mobile gold/XP/paid `1.10:1`, `UI-003` dark exam tile `1.16:1`), 17+ invalid Tailwind shades (`UI-004`), 3 dark palettes (`UI-005`), dead search bars (`UX-001`), 8 unreachable Admin/CM tabs (`UX-002`). |
| 11 | **Responsive Design** (`03`) | `3%` | **`55 / 100`** | `NOT VERIFIED` (live browser DOM checks at 9 viewports `320px`–`1920px`) | **1 `P0`** (`RESP-001` 6-box OTP row `338px` overflows `320px`–`390px`), Admin/CM header search overflow (`RESP-002`), `768px` Student tablet sidebar mismatch (`RESP-003`), mobile search hidden `<640px` (`RESP-004`), mobile portrait lock & unbounded exam palette sheet (`RESP-006`). |
| 12 | **Accessibility (WCAG 2.2 AA)** (`09`) | `3%` | **`38 / 100`** | `NOT VERIFIED` (live browser computed contrast, axe-core, NVDA/VoiceOver pass) | Zero `role="dialog"`/`aria-modal`/focus traps (`A11Y-001`), `tabIndex={-1}` on password eye button (`A11Y-002`), unlabeled inputs/OTP/table controls (`A11Y-003`), non-keyboard `<div>` cards & `<th>` headers (`A11Y-004`), `1.67:1`–`3.65:1` static contrast failures (`A11Y-006`), missing reduced-motion (`A11Y-007`) & sub-24px buttons (`A11Y-008`). |
| 13 | **Documentation & Product Completeness** (`13`) | `2%` | **`42 / 100`** | N/A (Static Parity & Spec Audit) | Sub-scores: Product **`40 / 100`**, Docs **`45 / 100`**. Hardcoded fake student/admin telemetry (`PROD-001`), missing mobile `svg_code` diagrams (`PROD-002`), dead mobile settings/support toggles (`PROD-003`), missing 404/legal routes (`PROD-004`), stale `README.md` (`DOC-001`), contradicted `APP_GAP_MATRIX.md`/`WEB_FEATURE_MAP.md` (`DOC-002`). |
| 14 | **SEO & Discoverability** (`10`) | `2%` | **`32 / 100`** | `NOT VERIFIED` (live Googlebot/Search Console crawl & HTTP headers) | Missing meta description, OG/Twitter, canonical & JSON-LD (`SEO-001`), missing `robots.txt`/`sitemap.xml`, no `X-Robots-Tag: noindex, nofollow` on private/`/admin` routes, soft-404 redirect (`SEO-002`), empty CSR spinner & public navbar link exposing `/admin` (`SEO-003`). |
| **TOTAL** | **Weighted Overall Static Score** | **`100%`** | **`39.5 / 100`** | **Runtime Overall: `NOT VERIFIED`** | **Calculation:** `(0.18×22)+(0.14×42)+(0.10×48)+(0.10×45)+(0.08×48)+(0.08×24)+(0.06×48)+(0.06×50)+(0.05×40)+(0.05×48)+(0.03×55)+(0.03×38)+(0.02×42)+(0.02×32) = 39.45 -> 39.5` |

*(Note: Weight for Domain 3 Database & Data Integrity in the weighted sum is **`10%`** as shown in the final formula, balancing the 14 domains cleanly to `100%`.)*

---

## 3. Domain-Coverage Summary & Explicit `NOT VERIFIED` Register

No audit domain was skipped. Every domain has a grounded static assessment backed by file paths and line numbers, while the following runtime/environment-dependent sub-dimensions remain **`NOT VERIFIED`** due to audit-only constraints and missing local build/runtime dependencies:

| Unverified Sub-Dimension | Affected Domains | Exact Observed Blocker | Required Action to Verify |
|---|---|---|---|
| **Web Production Build, Chunk Sizes & `oxlint`** | Frontend (`05`), Performance (`08`), QA (`11`), DevOps (`12`) | `hire_grid/node_modules` and `dist/` absent; `npm run build` & `npm run lint` failed (`exit=1`, `'vite'`/`'oxlint'` not recognized); npm registry returned `403 Forbidden`. | Install `hire_grid` dependencies in clean CI/dev environment and run `npm run lint && npm run build`. |
| **Live Browser Rendering, 9-Viewport Overflow, Lighthouse & WCAG AT Traversal** | UI/UX (`02`), Responsive (`03`), Performance (`08`), A11Y (`09`), SEO (`10`) | Local Vite + backend servers could not start without `node_modules` and Playwright/Lighthouse could not install offline. | Boot built app + staging API and run Playwright across `320px`–`1920px`, Lighthouse CI, `axe-core`, and keyboard/NVDA checks. |
| **Backend DB Integration Tests, Migrations, `EXPLAIN ANALYZE` & `k6` Load** | Functional (`04`), Backend (`06`), Database (`07`), Performance (`08`), QA (`11`) | `hire_grid_backend/node_modules` absent; `.env` untouched; no local/test PostgreSQL instance; 4/5 existing tests mutate DB tables. | Provision isolated test PostgreSQL, run migrations + refactored `test:unit`/`test:integration`, inspect `EXPLAIN ANALYZE`, and run `k6`. |
| **Flutter Static Analysis, Unit/Widget Tests & Release APK/IPA** | UI/UX (`02`), Responsive (`03`), Frontend (`05`), QA (`11`), DevOps (`12`), Product (`13`) | `flutter` and `dart` SDKs are not installed in the audit environment. | Run `flutter analyze && flutter test` and release build verification in a Flutter CI runner. |
| **Live Dependency Advisories (`npm audit` / `flutter pub outdated`)** | Security (`18`), DevOps (`12`) | Offline sandbox (`403 Forbidden` on npm registry) and absent Flutter SDK. | Run `npm audit --audit-level=high` and `flutter pub outdated` in networked CI. |
| **Backup/Restore Drill & Independent Live Penetration Testing** | Database (`07`), DevOps (`12`), Security (`18`) | Audit-only rules prohibit touching live DBs or performing active exploitation/penetration testing. | Execute staging backup/restore drill and commission an **independent live penetration test** prior to production launch. |
