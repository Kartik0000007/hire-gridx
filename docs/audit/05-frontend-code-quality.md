# 05 — Frontend Code Quality Audit

**Scope:** `HireGrid_WebVersion/hire_grid/src/` (React 19, Vite 8, Tailwind CSS v4, custom hooks, API/cache/SSE clients, `firebase.js` shim) and `HireGrid_WebVersion/HireGridX/lib/` (Flutter / Riverpod / Dio / GoRouter).  
**Build & Lint Execution Status:** `NOT VERIFIED` — `hire_grid/node_modules` and `hire_grid/dist` are absent, npm registry returned `403 Forbidden`, and `flutter`/`dart` CLI is not installed (`flutter analyze` / `oxlint` / `vite build` could not run). All findings below are confirmed via static source inspection.

---

## 1. Component Composition & Architecture

### 1.1 Extreme Monolithic Components (`FE-M3-05`)
Several React files exceed maintainable component boundaries by bundling data fetching, business rules, multiple modals, forms, and rendering into single 1,000–2,677-line files:
- `hire_grid/src/components/admin/AdminModulesTab.jsx`: **2,677 lines**
- `hire_grid/src/pages/student/StudentDashboard.jsx`: **2,418 lines** (mixes exam engine, anti-cheat orchestration, onboarding, specialty switching, master-module subviews, and tab routing)
- `hire_grid/src/components/admin/AdminPlacementMissionTab.jsx`: **1,378 lines**
- `hire_grid/src/components/admin/AdminBranchesTab.jsx`: **1,260 lines** (defines `function TreeNode` *inside* the parent render function at line 582, causing full unmount/remount of tree nodes on every parent state update!)
- `hire_grid/src/pages/admin/ContentManagerDashboard.jsx`: **1,207 lines**
- `hire_grid/src/components/admin/AdminUsersTab.jsx`: **1,073 lines**

### 1.2 Firestore-to-REST Compatibility Shim (`src/firebase.js`) & Dead Logger (`src/auditLogger.js`)
- `hire_grid/firebase-applet-config.json` sits at root alongside `src/firebase.js`, yet Firebase SDK is **not** in `package.json`. Instead, `src/firebase.js` (400 lines) mocks Firestore primitives (`collection`, `doc`, `query`, `where`, `orderBy`, `limit`, `getDoc`, `getDocs`, `setDoc`, `addDoc`, `updateDoc`, `deleteDoc`, `onSnapshot`, `writeBatch`) over `/api/...` REST endpoints + `setInterval(..., 90000)` polling.
- `getDocs` (`firebase.js:232`) extracts arrays via a brittle hardcoded union (`res.modules || res.companies || ... || res.plans || []`) omitting `res.data`, `res.purchases`, `res.revision_modules`, `res.news`, and applies redundant client-side `.filter()` fallbacks (`lines 235-256`).
- `src/auditLogger.js` (4 lines) is a stubbed no-op (`return;`) still imported and awaited across `AdminUsersTab`, `AdminPlansTab`, `AdminCompaniesTab`, `AdminModulesTab`, `AdminPaymentRequestsTab`, and `HierarchyBuilder`.

### 1.3 Duplicate / Unused Code & Dead Branches
- `App.jsx:57,140`: `appState === "BOOTING"` branch is unreachable dead code (`appState` is initialized to `"OFFLINE"` or `"READY"` and never set to `"BOOTING"`).
- `useFullScreenSecurity.js` (100 lines): Superseded by `useExamAntiCheat.js` and unused by any component.
- `StudentDashboard.jsx`: Unused `handleCompanyClick` (`366`), `isProfileOpen` (`373`), `lbCategory`/`lbContextId` (`376-377`), `branches` array (`991`), `userFlair`/`getEliteFlair` (`456,1004`), empty `useEffect` (`651-653`), and unreachable review-mode anti-cheat modal (`1551-1589`).
- `PremiumPurchaseView.jsx:61`: Unused `duration` state.

---

## 2. Hooks, State & Lifecycle Defects

### 2.1 Event Listener & Timer Memory Leaks in `useExamAntiCheat` + `useWatermark` (`FE-M3-01`)
- **`useExamAntiCheat.js:341-346`**: Registers an inline anonymous arrow function on `window.addEventListener("keyup", (e) => { ... }, true)` without storing a named reference, so `removeEventListener` (`lines 352-366`) **never removes it**.
- **Amplifier in `useWatermark.js:12-17`**: `triggerWatermarkVisibility` is recreated on every render (no `useCallback`) and schedules an uncleaned `setTimeout(..., 15000)`. Because `useExamAntiCheat` puts `triggerWatermarkVisibility` and `currentQuestionIndex` in `registerViolation`'s dependency array (`lines 222-233`), and `registerViolation` in the listener `useEffect` dependency array (`line 367`), **all document/window anti-cheat listeners tear down and re-attach on every render/question change, leaking a permanent `keyup` listener per cycle**.
- **Uncleaned `setTimeout` (`useExamAntiCheat.js:213`)**: Auto-submit `setTimeout(() => onAutoSubmit("anti_cheat"), 1200)` is not cleared on unmount.

### 2.2 Broken `AbortController` Cleanup in `useDataFetch.js` (`FE-M3-02`)
- **`useDataFetch.js:44-50`**: `fetchData` is declared `async`, so `const cleanup = fetchData();` receives a `Promise`, **not** the inner `() => controller.abort()` function. The cleanup check `if (typeof cleanup === "function") cleanup()` is **always `false`**, so in-flight requests are never aborted on component unmount.

### 2.3 Placement Mission Heartbeat Endpoint Bug (`FE-M3-02`)
- **`StudentDashboard.jsx:204`**: The 30-second heartbeat `useEffect` calls `api.post(\`/attempts/\${attemptId}/sync\`, ...)` regardless of `isPlacementAttempt` (unlike `handleSelectOption` at line 804 which properly switches to `/placement-mission/attempts/${attemptId}/sync`). Placement mission heartbeats hit the wrong endpoint.

### 2.4 Non-Existent Query Param Option in `AdminRevisionModulesTab.jsx` (`FE-M3-04`)
- **`AdminRevisionModulesTab.jsx:183`**: Calls `api.get("/admin/revision-modules/pool-size", { params: { topicId, moduleIds } })`. However, `src/lib/api.js` (`request`) wraps native `fetch` and does **not** serialize `requestOptions.params` into query strings, so `/pool-size` never receives `topicId` or `moduleIds`.

### 2.5 Uncoordinated 3-Layer Caching & Cache Invalidation Bug (`FE-M3-03`)
Three separate client caches exist without coordination:
1. **`src/firebase.js:148-174`**: `setCache()` stores `localStorage` keys prefixed with `cache_${getCacheUserId()}:${key}` (e.g., `cache_u1:/companies`), **but** `invalidateCache(collectionName)` checks `queryKey.startsWith("/companies")` without stripping `${userId}:`. Consequently, `localStorage` collection caches are **never invalidated on writes** (`setDoc`/`addDoc`/`updateDoc`/`deleteDoc`), serving stale collection data after reload until TTL (up to 60 minutes!).
2. **`src/lib/api.js:7`**: `responseCache` is keyed only by `path` (not user-scoped). On logout/login without full page reload, a subsequent user can read cached responses from the prior user within the 30s TTL.
3. **`src/hooks/useApiData.js:4`**: `cacheMap` is also module-global and un-scoped by user ID, and `mutate()` / `fetchData()` lack `AbortController` or unmount guards (`setLoading(false)` runs in `finally` after unmount).
4. **`StudentDashboard.jsx:62` & `AdminSystemHealthTab.jsx:18`**: Two more module-level `cachedMasterData` / `cachedHealthData` globals bypass both `api.js` and `firebase.js` caches.

---

## 3. API, Auth Guard, Realtime & Security Rendering Patterns

### 3.1 Hard Reloads, Base64url Parsing & Infinite SSE Reconnects (`FE-M3-08`, `FE-M3-07`)
- **`api.js:235`**: Forces `window.location.href = "/"` on `401` or `404` for `/users/`, causing full browser reloads even on `/admin` routes (losing admin route context) instead of using Router navigation.
- **`authGuard.js:20`**: Uses `atob(parts[1])` directly without normalizing JWT base64url (`-` -> `+`, `_` -> `/`) or padding `=`, which throws `InvalidCharacterError` on tokens containing `-` or `_`, falsely logging out valid users.
- **`realtime.js:87` & `realtime_service.dart:170`**: Reconnect blindly every 5 seconds indefinitely on error with no exponential backoff, max retry cap, or offline check, and pass JWT tokens in URL query parameters (`?token=...`).

### 3.2 Unsafe SVG / Diagram Rendering (`FE-M3-06`)
- **`MathText.jsx:10,21`**: Initializes `mermaid` with `securityLevel: "loose"` and renders Mermaid SVG via `dangerouslySetInnerHTML={{ __html: svg }}` **without** `DOMPurify.sanitize()`.
- **`SvgDiagram.jsx:135`**: Renders raw SVG strings via `dangerouslySetInnerHTML={{ __html: content.data }}` **without** `DOMPurify.sanitize()` (unlike its `MermaidDiagram` sibling at line 17 which does sanitize).
- **`SvgDiagram.jsx:40-71`**: `CircuitikzDiagram` appends `<script type="text/tikz">` expecting `tikzjax`, which is missing from `index.html` and `package.json`, causing Circuitikz diagrams to fail silently.

---

## 4. CSS, Tailwind v4 & Asset Quality

- **`index.css:110-148`**: Tailwind v4 `@theme` overwrites standard scales (`--color-emerald-500`, `--color-emerald-600`, `--color-blue-500`, `--color-teal-500` all `#14532D`; `--color-slate-50/100` both `#FAF7F0`), breaking utility assumptions across the entire app (`UI-M3-01`).
- **Invalid Tailwind Shade Classes**: Over 17 non-existent shade classes (`slate-850`, `slate-750`, `slate-655`, `slate-650`, `slate-455`, `slate-450`, `slate-350`, `slate-255`, `slate-250`, `slate-205`, `slate-105`, `emerald-750`, `emerald-550`, `emerald-455`, `emerald-450`, `rose-550`, `slate-805`) appear across 15+ files (`UI-M3-02`).
- **`student.css`**: Contains ~600 lines of unused legacy styles alongside duplicate `@media print` and `.skeleton-shimmer` rules already in `index.css`.
- **Google Fonts Blocking Import (`index.css:1`)**: `@import url('https://fonts.googleapis.com/...')` inside CSS blocks render/paint on external network latency; `index.html` lacks `<link rel="preconnect">`.
- **`Toast.jsx:58-67`**: Uncleaned nested `setTimeout` timers inside `ToastItem`.

---

## 5. Flutter (`HireGridX/lib/`) Code Quality

- **`exam_screen.dart:75-87,363` (`FE-M3-07`)**: On exam initialization error, `_initializeExam()` silently falls back to `MockData.sampleQuestions` instead of displaying an error/retry state; on submit error, `_submitExam()` swallows exceptions (`catch (_) {}`) and navigates to `/exam/:attemptId/result`! Also uses deprecated `PopScope.onPopInvoked` (`line 439`).
- **`dashboard_screen.dart:43-53` (`FE-M3-07`)**: `RefreshIndicator.onRefresh` calls `ref.refresh(...)` without awaiting `.future` on `FutureProvider`s, dismissing the spinner prematurely.
- **`dio_client.dart:30,115`**: Hardcodes `'X-Client-Platform': 'android'` even when built for iOS/Web/Desktop; `deduplicatedGet` cache key `'$path?${queryParameters?.toString()}'` is sensitive to map key ordering.
- **`main.dart:13,18`**: Duplicate `WidgetsFlutterBinding.ensureInitialized()` calls.
- **`app_providers.dart:151`**: Mutates `newsForceRefreshProvider` inside `FutureProvider` via `Future.microtask` (and same for `companiesForceRefreshProvider` at line 213) — fragile side-effect pattern during provider build.
- **`dart analyze` / `flutter test`**: `NOT VERIFIED` (`flutter`/`dart` not installed in environment).
