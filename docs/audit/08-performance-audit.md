# 08 — Performance Audit

**Audit Scope:** `hire_grid/` (React 19 + Vite 8 + Tailwind CSS v4), `hire_grid_backend/` (Node.js + Express 5 + PostgreSQL/Neon), `HireGridX/` (Flutter / Dart mobile client)  
**Mode:** Strictly Non-Destructive Static & Offline Audit (`HireGrid_WebVersion/` unmodified)  
**Date:** 2026-12-26  

---

## 1. Testing Conditions & Measurement Scope

### 1.1 Environment State (Observed)
| Parameter | Observed Value |
|---|---|
| Operating System | Windows `win32 10.0.26300` (`x64`) |
| CPU | 20 logical processors (`12th Gen Intel(R) Core(TM) i7-12650HX`) |
| System RAM | `15.73 GB` total (`4.70 GB` free at check time) |
| Node.js / npm | `v24.22.3` / `11.19.1` |
| Flutter / Dart SDK | **NOT INSTALLED** (not in `PATH` or standard directories) |
| `hire_grid/node_modules` | **NOT PRESENT** (`False`) |
| `hire_grid/dist` | **NOT PRESENT** (`False`) |
| `hire_grid_backend/node_modules` | **NOT PRESENT** (`False`) |
| `.env` / PostgreSQL DB | `.env` absent in repo; no live PostgreSQL / Neon instance connected |
| Network Registry | Offline/sandboxed (`npx` registry returns `403 Forbidden`); `vite` and `oxlint` unavailable locally |

### 1.2 Measured Static Metrics vs. `NOT VERIFIED` Runtime Metrics

#### Measured Static Artifacts (Observed on Disk)
- **`hire_grid/` source footprint**: `74` files in `src/`, totaling `1,182.09 KB`. Largest source modules:
  - `src/components/admin/AdminModulesTab.jsx`: `126.17 KB` (`2,677` lines)
  - `src/pages/student/StudentDashboard.jsx`: `112.99 KB` (`2,418` lines)
  - `src/components/admin/AdminPlacementMissionTab.jsx`: `66.98 KB` (`1,378` lines)
  - `src/pages/admin/ContentManagerDashboard.jsx`: `59.89 KB` (`1,207` lines)
  - `src/components/admin/AdminUsersTab.jsx`: `53.82 KB` (`1,073` lines)
  - `src/components/admin/AdminBranchesTab.jsx`: `52.68 KB` (`1,260` lines)
- **`hire_grid/public/` static assets**:
  - `dark_logo.png`: **`470,312` bytes (`459.29 KB`)**
  - `favicon.ico`: `20,000` bytes (`19.53 KB`)
  - `favicon.png`: `9,983` bytes (`9.75 KB`)
  - `favicon.svg`: `9,522` bytes (`9.30 KB`)
  - `icons.svg`: `5,055` bytes (`4.94 KB`)
- **Lockfile dependency graph sizes**:
  - `hire_grid/package-lock.json`: `382` resolved package entries (`16` direct `dependencies`, `5` `devDependencies` in `package.json`)
  - `hire_grid_backend/package-lock.json`: `215` resolved package entries (`15` direct `dependencies`, `1` `devDependency` in `package.json`)
- **`HireGridX/` asset footprint**:
  - `assets/images/Application logo.png`: `172,163` bytes (`168.13 KB`)
  - `assets/images/app_logo.png`: `172,163` bytes (`168.13 KB`) — byte-for-byte duplicate

#### Explicitly `NOT VERIFIED` Runtime & Build Metrics (With Exact Blockers)
| Metric / Area | Status | Exact Blocker |
|---|---|---|
| Vite production build timing & output `dist/` chunk sizes | `NOT VERIFIED` | `hire_grid/node_modules` absent; `npm run build` failed (`'vite' is not recognized`, exit `1`); npm registry blocked (`403 Forbidden`) |
| Lighthouse / Core Web Vitals (`LCP`, `INP`, `CLS`, `TTFB`) | `NOT VERIFIED` | No built `dist/` or running Vite dev/preview server without `node_modules` |
| Live API endpoint p50/p95 latencies & PostgreSQL `EXPLAIN ANALYZE` | `NOT VERIFIED` | `hire_grid_backend/node_modules` absent and no live/local PostgreSQL instance configured |
| `k6` load test (`200–300` VUs) throughput & error rate | `NOT VERIFIED` | No running backend/DB server and `k6` runtime not executed |
| Flutter APK/IPA release size, frame rasterization, DevTools memory | `NOT VERIFIED` | Flutter/Dart SDK not installed on system |

---

## 2. Web Frontend (`hire_grid/`) Static Performance Findings

### 2.1 Eager Heavy Dependencies in `StudentDashboard` & `manualChunks` Collision (`PERF-M1-04`)
- **Evidence**:
  - `src/App.jsx:12-14` properly lazy-loads the three top-level dashboards (`StudentDashboard`, `AdminDashboard`, `ContentManagerDashboard`), and `AdminDashboard.jsx:35-51` and `ContentManagerDashboard.jsx:43-64` lazy-load their admin tabs.
  - However, `src/pages/student/StudentDashboard.jsx:42,59` **eagerly** imports `SvgDiagram.jsx`, `MathText.jsx`, and all 7 student sub-views (`PremiumPurchaseView`, `StudentHierarchyView`, `PlacementMissionView`, `StudentDashboardView`, `StudentProfileView`, `StudentPlansView`, `StudentFeedbackView`, `StudentCompaniesView`).
  - Both `src/components/common/SvgDiagram.jsx:2` and `src/components/common/MathText.jsx:5` perform top-level static `import mermaid from "mermaid"`, and `MathText.jsx:2-4` statically imports `react-markdown`, `remark-math`, and `rehype-katex`. Consequently, opening `/student-dashboard` pulls `mermaid` and `katex` before a student opens any question or diagram.
  - Similarly, `src/pages/admin/ContentManagerDashboard.jsx:33-41` and `src/components/admin/AdminOverviewTab.jsx:30-37` statically import `recharts` instead of lazy-loading chart widgets.
  - In `hire_grid/vite.config.js:22-37`, `manualChunks(id)` evaluates:
    ```js
    if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
      return 'vendor-react';
    }
    ```
    Because `id.includes('react')` matches **any** dependency path containing the substring `react` before later branches, packages like `react-markdown` are folded into `vendor-react` instead of a dedicated markdown/math chunk.

### 2.2 Unused Heavy Package & Oversized Auth Logo Asset (`PERF-M1-05`)
- **Evidence**:
  - `hire_grid/package.json:15` declares `"@google/genai": "^2.4.0"`, but a recursive search across all `74` files in `hire_grid/src/` found **zero** imports of `@google/genai` (MCQ parsing runs server-side in `hire_grid_backend`).
  - `hire_grid/public/dark_logo.png` is `470,312` bytes (`459.29 KB`) and is rendered on public auth routes (`/` and `/admin`) at `height: 40px` in `src/components/auth/AuthBrand.jsx:98-101` and `src/components/auth/AuthLayout.jsx:19-23` without explicit `width`/`height` HTML attributes or `fetchpriority="high"`. Replacing or compressing it to WebP/SVG (comparable to `favicon.svg` at `9.30 KB`) would cut public entry image transfer by >95%.

### 2.3 Redundant Polling (`firebase.js` 90s Interval), Synchronous `localStorage` Caching, and Disconnected Cache Layers (`PERF-M1-06`)
- **Evidence**:
  - `src/firebase.js:322-353` implements `onSnapshot` using `setInterval(fetchAndCallback, 90000)` (`line 346`), running an independent 90-second HTTP poll per active subscription. `AdminUsersTab.jsx:68-101` mounts **4 concurrent `onSnapshot` pollers**, `StudentHierarchyView.jsx:116-175` mounts **3**, `AdminPlansTab.jsx:81-90` mounts **2**, and `AdminPremiumAnalyticsTab.jsx:17-25` mounts **2**.
  - On top of SSE (`src/lib/realtime.js`), `StudentDashboard.jsx:208-224` runs an additional 30-second exam sync `setInterval` during active tests (expected for anti-cheat/state sync, though `answers` is in the effect dependency array, meaning **every radio click tears down and recreates the `setInterval`**!).
  - `firebase.js:126-134` synchronously serializes entire collection payloads via `JSON.stringify` into `localStorage` (`cache_${userId}:${url}`), blocking the main thread on large admin/module datasets and risking `QuotaExceededError` (~5 MB limit). `invalidateCache()` (`firebase.js:138`) executes `memoryCache.clear()`, wiping unrelated cached endpoints.
  - Four disconnected client-side cache layers exist: `api.js` `responseCache` (`30s` TTL), `useApiData.js` `cacheMap` (`30s` TTL), `firebase.js` `memoryCache`/`localStorage` (`1m–60m` TTL), and `StudentDashboard.jsx:63` `cachedMasterData` (`30s` TTL). SSE sync events in `src/lib/realtime.js:42-60` only call `invalidateCache` in `api.js`—they do **not** invalidate `firebase.js` `localStorage`/`memoryCache` or `useApiData.js` `cacheMap`, leaving stale cached views for up to 60 minutes.

### 2.4 Monolithic Components & Unvirtualized Lists
- `AdminModulesTab.jsx` (`2,677` lines, `126.17 KB`) and `StudentDashboard.jsx` (`2,418` lines, `112.99 KB`) centralize dozens of `useState` hooks and large lists/tables in single components without sub-view lazy loading or list virtualization, increasing re-render scope on state updates.

---

## 3. Backend (`hire_grid_backend/`) Static Performance Findings

### 3.1 Unbounded `memoryCache` & Cross-Branch Cache Key Collision (`PERF-M1-01`)
- **Evidence**:
  - `src/middlewares/cache.middleware.js:11-57` stores GET responses in an **unbounded** `const memoryCache = new Map()` with zero `maxEntries` cap and zero periodic expiration sweep (unlike `src/services/cache.service.js:10-21`, which enforces `maxEntries = 500` and a 5-minute cleanup interval). Any caller varying query string parameters can grow `memoryCache` indefinitely on Render's memory-constrained tier.
  - `getCacheKey(req)` (`cache.middleware.js:14-21`) computes `cache:${platform}:${roleGroup}:${url}`—omitting `branchId` and `user.id`. Yet `src/routes/api.routes.js:50,63,88` applies `cacheResponse(30000)` to `GET /api/modules`, `GET /api/companies`, and `GET /api/hierarchy-nodes`, all of which filter results per student `userBranchId` (`modules.repository.js:17`, `companies.service.js:17`). A cached response generated for a CSE student is served to an ECE student during the 30-second window.

### 3.2 Full-Table `questions` Aggregation, Correlated Recursive CTEs & Missing Composite Mapping Index (`PERF-M1-02`)
- **Evidence**:
  - `src/modules/modules/modules.repository.js:57-61` executes:
    ```sql
    LEFT JOIN (
      SELECT module_id, COUNT(*) AS count
      FROM questions
      GROUP BY module_id
    ) qc ON qc.module_id = m.id
    ```
    This aggregates the entire `questions` table on every cache miss (same pattern in `placement-mission.repository.js:56-60`).
  - `src/utils/platformHelper.js:53-95` (`getPlatformSqlFilter`) injects nested correlated `WITH RECURSIVE anc AS (...)` queries per row for `hierarchy_nodes` and `modules`.
  - `src/utils/queryBuilder.js:106-135` adds multiple correlated `EXISTS`/`NOT EXISTS` subqueries against `content_branch_mappings` and `company_branch_mappings`. In `src/database/init.js:691`, `content_branch_mappings` only defines `idx_cobm_content ON content_branch_mappings(content_id, content_type)` without `branch_id` or `assignment_scope`, forcing extra heap/table lookups on filtered queries.

### 3.3 Unpaginated Endpoints, Full-Table Stats Aggregation & Repeated `information_schema` Queries (`PERF-M1-03`)
- **Evidence**:
  - `src/utils/queryBuilder.js:211-223` only appends `LIMIT`/`OFFSET` when `reqQuery.limit !== undefined`. Endpoints like `GET /api/users` (`users.repository.js:7-19`), `GET /api/companies`, `GET /api/modules`, `GET /api/hierarchy-nodes`, `GET /api/feedbacks`, `GET /api/access-requests`, and `GET /api/device-requests` have no default pagination cap, returning full tables (including JSONB columns) when `limit` is omitted (which `firebase.js` `getDocs` omits by default).
  - `src/modules/misc/misc.service.js:50-67` (`GET /api/stats`) executes a full `COUNT(*)` on `users` and an unindexed `LEFT JOIN` `AVG(s.score)` across `modules` and `first_attempts`, protected only by a `15s` middleware cache.
  - `src/modules/companies/companies.service.js:88-94` queries `SELECT data_type FROM information_schema.columns WHERE table_name = 'companies' AND column_name = 'created_at'` on **every** `saveCompany` write instead of resolving schema metadata once at startup.

### 3.4 Compression, Neon Pooler Config, Retry/Timeout Budget Mismatch (`PERF-M1-07`)
- **Positive baselines observed**:
  - `src/app.js:31`: `compression()` is enabled globally.
  - `src/config/database.js:5-8`: Automatically rewrites Neon `.neon.tech` URLs to `-pooler.neon.tech`, caps `max: 10`, sets `idleTimeoutMillis: 15000`, and implements exponential retry delays (`300ms`, `700ms`, `1500ms`) on transient socket/admin-shutdown errors.
  - `src/app.js:59-77`: `/health` and `/ping` avoid touching Neon compute (`SELECT 1` only runs on `/ready`).
  - `src/modules/revision/revision.controller.js:41-95` batches pool-size counts via `WHERE module_id = ANY($1::varchar[])` (note: legacy `controllers/revisionController.js:34-61` still contains the older N+1 `Promise.all(result.rows.map(...))` version, though `api.routes.js` routes HTTP requests to `src/modules/revision/`).
- **Defects observed**:
  - `src/config/database.js:18-21` duplicates `keepAlive: true, keepAliveInitialDelayMillis: 10000` twice in the `connectionString` `Pool` object and omits it in the `DB_HOST` fallback `Pool` (`lines 24-36`).
  - `src/config/database.js:17` sets `connectionTimeoutMillis: 20000` with up to 3 retry attempts (`lines 77-113`), while `src/app.js:34` sets `requestTimeout(18000)`. A single stalled Neon cold-start connection attempt (`20s`) exceeds the `18s` HTTP timeout (`504 SERVER_TIMEOUT`), and `timeout.middleware.js:12` does not exclude `/api/realtime/stream` (SSE) or `/api/parse-mcq` (Gemini AI parsing).

---

## 4. Mobile App (`HireGridX/`) Static Performance Findings (`PERF-M1-08`)

- **Uncached Network Images**: `pubspec.yaml:13-33` lacks `cached_network_image`. `lib/features/home/presentation/dashboard_screen.dart:705,820` and `lib/features/news/presentation/news_screen.dart:83,168` render remote images via raw `Image.network` without disk caching or `cacheWidth`/`cacheHeight` decode constraints.
- **Duplicate Asset Bundling**: `HireGridX/assets/images/Application logo.png` (`172,163 B`) and `HireGridX/assets/images/app_logo.png` (`172,163 B`) are byte-identical files both referenced by `lib/shared/widgets/brand_logo.dart:30-37`.
- **Runtime Google Fonts Fetching & Allocation**: `lib/core/theme/text_styles.dart:8-63` invokes `GoogleFonts.poppins` and `GoogleFonts.inter` inside static getters without bundled `.ttf` assets in `pubspec.yaml`, triggering runtime font downloads on cold launch and allocating fresh `TextStyle` objects on every access.
- **Broad Riverpod Invalidation**: `lib/core/network/realtime_service.dart:45-79` invalidates 10 providers simultaneously (`companiesListProvider`, `newsListProvider`, `currentMissionProvider`, `leaderboardProvider`, `branchesProvider`, `plansListProvider`, `continueLearningProvider`, `subjectsProvider`, `revisionSchedulesProvider`, `notificationsListProvider`) on any `applyPendingUpdate()` or `syncOnResume()` regardless of which `entity` changed.
- **Positive baselines observed**: `lib/core/network/dio_client.dart:123-146` implements in-flight GET deduplication (`_inFlightRequests`) and bounded exponential retries (`300ms`, `700ms`, `1500ms`) for Render cold starts.

---

## 5. Ranked Optimization Matrix (Impact vs. Effort)

| Rank | Issue ID | Optimization | Impact | Effort | Target Files |
|---|---|---|---|---|---|
| 1 | `PERF-M1-01` | Replace unbounded `memoryCache` in `cache.middleware.js` with `CacheService` (bounded LRU/500 cap) and include `branchId` (or bypass middleware cache on branch-filtered routes) | High (prevents OOM & cross-branch cache poisoning) | `S` | `hire_grid_backend/src/middlewares/cache.middleware.js`, `src/routes/api.routes.js` |
| 2 | `PERF-M1-04` | Lazy-load `mermaid` / `katex` inside `SvgDiagram`/`MathText` and `recharts` in dashboards; fix `vite.config.js` `manualChunks` (`id.includes('/node_modules/react/')`) | High (removes heavy diagram/math/chart bundles from initial dashboard load) | `M` | `hire_grid/vite.config.js`, `SvgDiagram.jsx`, `MathText.jsx`, `StudentDashboard.jsx`, `ContentManagerDashboard.jsx` |
| 3 | `PERF-M1-02` | Cache/precompute per-module `question_count` (or filter subquery by candidate module IDs), replace per-row recursive CTEs with materialized depth/path or batch lookup, and add composite index `(content_id, content_type, branch_id, assignment_scope)` | High (eliminates full-table `questions` scan & correlated CTEs) | `M` | `modules.repository.js`, `platformHelper.js`, `init.js` |
| 4 | `PERF-M1-06` | Unify frontend caching (`api.js` + `firebase.js` + `useApiData.js`), wire SSE `realtime.js` events to invalidate `firebase.js` caches, remove redundant 90s `onSnapshot` polling where SSE covers updates, and fix `StudentDashboard.jsx:223` `answers` dependency resetting the 30s sync interval | High (cuts redundant API traffic & stale UI reads) | `M` | `hire_grid/src/firebase.js`, `src/lib/realtime.js`, `src/pages/student/StudentDashboard.jsx` |
| 5 | `PERF-M1-05` | Remove unused `@google/genai` from `hire_grid/package.json` and compress/convert `dark_logo.png` (`459.29 KB`) to optimized WebP/SVG (`<25 KB`) with explicit `width`/`height` | Medium (reduces dependency bloat & improves public auth LCP) | `S` | `hire_grid/package.json`, `public/dark_logo.png`, `AuthBrand.jsx`, `AuthLayout.jsx` |
| 6 | `PERF-M1-03` | Enforce default `LIMIT` (e.g., `50–100`) on `applyQueryModifiers` / `GET /api/users` and cache `companies.created_at` column type once at startup instead of querying `information_schema` per write | Medium (caps payload size & removes extra write round-trip) | `M` | `queryBuilder.js`, `users.repository.js`, `companies.service.js`, `misc.service.js` |
| 7 | `PERF-M1-07` | Align `database.js` `connectionTimeoutMillis` (`~5000ms`) with `requestTimeout` (`18000ms`), remove duplicate `keepAlive` keys, and exclude `/realtime/stream` SSE from `requestTimeout` | Medium (predictable timeout budgets under Neon cold starts) | `S` | `src/config/database.js`, `src/middlewares/timeout.middleware.js` |
| 8 | `PERF-M1-08` | Add `cached_network_image` (with `cacheWidth`/`cacheHeight`), deduplicate `Application logo.png` / `app_logo.png`, bundle Poppins/Inter fonts locally, and scope SSE provider invalidation by `event['entity']` | Medium (cuts mobile bandwidth, APK size & UI rebuilds) | `S` | `HireGridX/pubspec.yaml`, `brand_logo.dart`, `text_styles.dart`, `realtime_service.dart`, `dashboard_screen.dart`, `news_screen.dart` |
