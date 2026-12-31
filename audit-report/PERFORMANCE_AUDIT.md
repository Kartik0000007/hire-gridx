# HireGrid_WebVersion — Performance Audit (`PERFORMANCE_AUDIT.md`)

**Audit Date:** 2026-12-28  
**Methodology:** Measured Vite dev/build inspection (`vite build` into scratch, Playwright DOM/network load checks) + static analysis of React hooks/components, backend SQL queries, caching, and connection pooling.  
*(Note: No artificial response times or Core Web Vitals numbers are fabricated; LCP/INP/CLS could not be benchmarked in production because `vite build` failed (`HG-002`) and backend boot failed (`HG-001`).)*

---

## Measured vs Theoretical Assessment

| Area | Measured Result / Blocker | Source |
|---|---|---|
| Vite Production Bundle (`npx vite build`) | **FAILED in 5.16s** (`4` parse errors across `StudentDashboardView.jsx:196`, `AdminMaintenanceTab.jsx:217`, `AdminSystemHealthTab.jsx:101`). `4673` modules transformed before failure. | Direct tool execution |
| Vite Dev Server Cold Start | Ready in **596 ms**, but emitted **dependency scan failure**, skipping pre-bundling optimization for `index.html` entries. | Direct tool execution |
| `oxlint src` | **4 errors, 195 warnings** in **45–98 ms** across `74` files (15 `react-hooks/exhaustive-deps` warnings). | Direct tool execution |
| Automated Load Test (`k6-load-test.js`) | Could not execute (backend fails boot + sandbox blocks localhost networking). | `node --check` + inspection |

---

## Frontend Performance Findings

### Finding ID: HG-035

**Title:** Oversized Monolithic Components & Unnecessary Heavy Dependencies in Frontend  
**Category:** Performance / Architecture  
**Severity:** P2  
**Confidence:** Confirmed  
**Affected file:** `AdminModulesTab.jsx` (2,677 lines), `StudentDashboard.jsx` (2,459 lines), `AdminPlacementMissionTab.jsx` (1,378 lines), `AdminBranchesTab.jsx` (1,260 lines), `ContentManagerDashboard.jsx` (1,209 lines), `AdminUsersTab.jsx` (1,073 lines), `hire_grid/package.json`  
**Evidence:** Multiple dashboard components exceed 1,000–2,600 lines with dozens of `useState` hooks in a single component scope, causing full subtree re-renders on every timer tick (`setTimeLeft` every 1,000 ms in `StudentDashboard.jsx:727`) or input keystroke. Additionally, `hire_grid/package.json` declares `razorpay`, `mermaid` (`cytoscape`/`dagre`), `recharts`, `motion`, `@google/genai`, and `katex`. While `vite.config.js` splits chunks cleanly (`vendor-diagrams`, `vendor-katex`, `vendor-charts`), `@google/genai` (2.11.0) in the frontend ships unused client AI SDK weight and leaks AI-parsing design assumptions to browser code.  
**Recommended solution:** Extract the 1-second exam timer into an isolated child component (`ExamTimer`) so `StudentDashboard` doesn't re-render thousands of nodes every second; split monolithic tabs (>400 lines) into focused subcomponents (`React.memo` on question lists); remove `razorpay` and `@google/genai` from frontend dependencies.

---

### Finding ID: HG-036

**Title:** `react-hooks/exhaustive-deps` Violations Causing Stale Closures & Unstable Effect Re-Runs  
**Category:** Performance / Frontend  
**Severity:** P2  
**Confidence:** Confirmed (`oxlint` verified 15 warnings)  
**Affected file:** `StudentDashboard.jsx:134, 341, 708, 729` (plus remaining hook warnings in student/admin views)  
**Evidence:** `oxlint` detected missing dependencies (`activeModule`, `syncUserTheme`, `handleFinishTest`) and invalid outer-scope dependencies (`auth.currentUser?.uid`) in `StudentDashboard.jsx`. Re-subscribing timers and effects on unrelated state changes causes extra API polls and UI flicker.  
**Recommended solution:** Wrap `handleFinishTest` and `syncUserTheme` in `useCallback`, move `currentQuestionIndex` out of timer `useEffect` dependencies (using `setTimeLeft(t => ...)` functional updater), and track auth state cleanly in React state/context.

---

### Finding ID: HG-041 (Performance Aspect)

**Title:** Sequential `for..of await` API Waterfall on Drag-and-Drop Reordering  
**Category:** Performance / Frontend  
**Severity:** P2  
**Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/components/common/SortableList.jsx`  
**Line number:** `64-73`  
**Evidence:** Reordering `N` companies or hierarchy nodes executes `for (const comp of updatedItems) { await api.post(...) }` sequentially—sending `N` serial HTTP `POST` requests rather than one bulk reorder endpoint, and silently swallows errors leaving optimistic state diverged.  
**Recommended solution:** Add a single `PATCH /api/:resource/reorder` backend endpoint accepting `[{ id, displayOrder }]` in one SQL `UNNEST` update.

---

## Backend, Database & Scalability Performance Findings

### Finding ID: HG-037

**Title:** Non-Shareable In-Memory State (Cache, Rate Limiters, SSE Tickets) Blocking Horizontal Scaling  
**Category:** Performance / Scalability  
**Severity:** P2  
**Confidence:** Confirmed  
**Affected file:** `hire_grid_backend/src/services/cache.service.js`, `realtime.service.js`, `middlewares/rateLimit.middleware.js`  
**Evidence:** `cache.service.js`, `realtime.service.js` (`clients`, `usedTickets`), and `express-rate-limit` all store state in single-process Node memory (`Map` / default MemoryStore). Scaling beyond 1 Render/Node worker breaks cache invalidation coherence, rate limiting accuracy, and SSE broadcasts. Additionally, `api.js` keeps a 500-entry `Map` cache in client memory, while legacy Firestore scans (`AdminModulesTab.jsx:917` loops over all `users` docs) create extreme O(N) read amplification.  
**Recommended solution:** Introduce Redis / Upstash for shared cache, rate limiting, and SSE pub/sub if scaling >1 instance, remove legacy Firestore full-collection scans, and add database indexes verified via `EXPLAIN ANALYZE` once `init.js` is repaired (`HG-001`).

---

## Scalability Readiness Summary

| Load Tier | Current Verdict | Primary Bottleneck / Blocker |
|---|---|---|
| **Small Load (<100 users)** | **Blocked** | Backend fails to start (`init.js` syntax error `HG-001`); frontend production build fails (`vite build` `HG-002`); `.env` points to placeholder domain (`HG-010`). |
| **Growing Load (100–5,000 users)** | **Unready** | Render free-tier cold starts, ephemeral local disk uploads lost on deploy (`HG-025`), unindexed `revision_schedule` queries (`init.js:536`), sequential reorder API waterfalls (`HG-041`), and legacy Firestore O(N) loops (`AdminModulesTab`). |
| **Large Scale (>5,000 concurrent)** | **Architectural Redesign Needed** | Single-process in-memory rate limits/caches/SSE (`HG-037`), no queue/worker separation for Gemini AI parsing or bulk notifications, no CDN-backed image optimization pipeline. |
