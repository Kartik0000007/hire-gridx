# HireGrid_WebVersion — UI/UX, Responsive & Accessibility Audit (`UI_UX_AUDIT.md`)

**Audit Date:** 2026-12-28  
**Inspection Methods:** Complete frontend source audit + live Playwright Chromium rendering across Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`375x812`) on `/` and `/admin` (`ui_inspect.py`), plus static `oxlint` analysis.  
**Note on Runtime Scope:** Authenticated student (`/student-dashboard`) and admin (`/admin-dashboard`, `/content-manager-dashboard`) routes could not be visually captured in a live authenticated session because the backend fails to boot (`HG-001`), `.env` points to `your-backend-domain.onrender.com` (`HG-010`), and `StudentDashboardView.jsx:196` fails Vite/Rolldown compilation (`HG-002`). Visual findings inside authenticated views are derived from full code review and explicitly verified.

---

## Live Playwright Visual & Responsive Results

| Route & Viewport | Horizontal Overflow (`scrollWidth > innerWidth`) | `<h1>` Count | Unlabeled Inputs | Failed Network Requests | Live Console Errors |
|---|---|---|---|---|---|
| `/` Desktop (`1440x900`) | No (`1440 === 1440`) | 1 (`STUDENT SIGN IN`) | **2 / 2** | Vite warmup aborts (initial load) | 0 |
| `/` Tablet (`768x1024`) | No (`768 === 768`) | 1 | **2 / 2** | `fonts.googleapis.com`, `your-backend-domain.onrender.com/health` & `/branches/active` | **6** |
| `/` Mobile (`375x812`) | No (`375 === 375`) | 1 | **2 / 2** | Same as tablet | **6** |
| `/admin` Desktop (`1440x900`) | No (`1440 === 1440`) | 1 (`OPERATOR SIGN IN`) | **2 / 2** | Google Fonts + `/health` x3 | **4** |
| `/admin` Tablet (`768x1024`) | No (`768 === 768`) | 1 | **2 / 2** | Same | **4** |
| `/admin` Mobile (`375x812`) | No (`375 === 375`) | 1 | **2 / 2** | Same | **4** |

### Visual Observations from Rendered Screenshots
1. **Student Login (`/`, Desktop & Mobile):** Clean centered dark card with clear green CTA (`SIGN IN ->`), zero overflow. However, bottom footer bar on 375px mobile places `© HIREGRIDX · EXAM · LEARN · CONNECT · GROW` flush against `● SYSTEM ONLINE` with near-zero horizontal breathing room.
2. **Operator Login (`/admin`, Desktop & Mobile):**
   - Renders `HireGridX` `/dark_logo.png` **twice** in a single fold (once in `.auth-nav` top bar and once in `.auth-brand` directly underneath—especially jarring on mobile 375px).
   - **False status indicator:** Both top-right navbar and bottom-right footer statically show green `SYSTEM ONLINE` even while `/health` calls fail with `net::ERR_NAME_NOT_RESOLVED`.
   - **Inconsistent palette:** Brand hero reads `ENGINEERING` (white) `COMMAND` (green) `CENTER` (green) because `auth.css:20` sets `--auth-blue-light: #22C55E`, clashing with the blue security shield and blue `AUTHENTICATE` button.

---

## Detailed UI/UX, Accessibility & Visual Findings

### Finding ID: HG-015

**Title:** `AdminAuth` Permanently Disables Submit Button on Empty Form Validation Failure  
**Category:** UI/UX / Frontend  
**Severity:** P1  
**Confidence:** Confirmed (Reproduced live in Playwright)  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/pages/admin/AdminAuth.jsx`  
**Line number:** `30-37`  
**Evidence:** `setLoading(true)` runs before checking `!email || !password`. When validation fails and hits `return;`, `setLoading(false)` is skipped.  
**Live Playwright Reproduction:** Bypassing native HTML5 `required` (`form.noValidate = true`) and clicking `AUTHENTICATE`: `before_disabled=False`, `after_disabled=True`, alert rendered `'Email and password are required.'`.  
**Recommended solution:** Move `setLoading(true)` after input validation or wrap the validation block so `setLoading(false)` runs in `finally`.  
**Verification:** Playwright test submitting empty form with `noValidate = true` and verifying button remains enabled (`disabled === false`).

---

### Finding ID: HG-028

**Title:** Hardcoded `SYSTEM ONLINE` Status Badge & Unwired Global Header Search  
**Category:** UI/UX / Frontend  
**Severity:** P1  
**Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/components/auth/AuthLayout.jsx`, `HireGrid_WebVersion/hire_grid/src/components/student/StudentHeader.jsx`  
**Line number:** `AuthLayout.jsx:17-47`; `StudentHeader.jsx` (full component)  
**Evidence:** `AuthLayout.jsx` renders static green `SYSTEM ONLINE` spans in both `<nav>` and `<footer>` with zero backend health state. `StudentHeader.jsx` renders a global search bar with no connected search filter or submit action across student modules.  
**Impact:** Misleads operators/students during outages and creates a dead interactive control in the student workspace.  
**Recommended solution:** Bind `AuthLayout` status badge to real `/health` state (showing `CONNECTING` / `OFFLINE` on failures) and connect or remove the global search input in `StudentHeader`.  
**Verification:** Block `/health` in DevTools Network tab and confirm badge updates from `SYSTEM ONLINE` to `BACKEND UNREACHABLE`.

---

### Finding ID: HG-030

**Title:** WCAG 2.2 AA Accessibility Failures — Unlabeled Inputs, Keyboard-Trapped Password Toggle & Low Contrast  
**Category:** Accessibility / UI/UX  
**Severity:** P2  
**Confidence:** Confirmed (Live DOM metrics & CSS inspection)  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/components/auth/AuthInput.jsx`, `PasswordInput.jsx`, `auth.css`, `ConfirmDialog.jsx`, `AdminPlacementMissionTab.jsx`  
**Line number:** `AuthInput.jsx:19-39`; `PasswordInput.jsx:19-55`; `auth.css:25, 421-452`; `ConfirmDialog.jsx:1-45`  
**Evidence:**  
1. `<label className="auth-label">` has no `htmlFor` attribute and `<input>` has no `id`, yielding **2/2 unlabeled inputs** detected by Playwright on `/` and `/admin`.  
2. `PasswordInput.jsx:45` sets `tabIndex={-1}` on the password visibility toggle `<button>`, making password reveal unreachable via keyboard `Tab`.  
3. `auth.css:25` defines `--auth-text-dim: #6B7280` used for `Forgot Password?`, footer metadata, and security warnings against `#1F2937` card / `#111827` page backgrounds (~3.6:1–4.0:1 contrast ratio, below WCAG 2.2 AA 4.5:1 minimum for normal text).  
4. Modals (`ConfirmDialog.jsx`, custom modals in `AdminModulesTab.jsx` / `AdminPlacementMissionTab.jsx`) lack `role="dialog"`, `aria-modal="true"`, Escape-key handling, and focus management.  
**Recommended solution:** Generate unique IDs (`React.useId()`) linking `<label htmlFor={id}>` to `<input id={id}>`, remove `tabIndex={-1}` on the password eye button, lighten `--auth-text-dim` to `#9CA3AF`+ (`>5.5:1`), and add `role="dialog" aria-modal="true"` + Escape/focus trap to modals.  
**Verification:** Re-run Playwright accessibility audit verifying `unlabeledInputs === 0`, full Tab traversal to show/hide password, and WCAG AA contrast `>= 4.5:1`.

---

### Finding ID: HG-031

**Title:** Duplicate Logo Placement, Cramped Mobile Footer & Hardcoded Dark Loading Shells in Light Theme  
**Category:** UI/UX  
**Severity:** P2  
**Confidence:** Confirmed (Live screenshots + CSS/JSX inspection)  
**Affected file:** `AuthLayout.jsx`, `AuthBrand.jsx`, `auth.css`, `index.html`, `Skeletons.jsx`, `ProgressCircuitLoader.jsx`, `DashboardLoader.jsx`, `index.css`  
**Line number:** `AuthLayout.jsx:17-22`, `AuthBrand.jsx:87-94`, `auth.css:548-595`, `index.css:254-264`, `Skeletons.jsx:1-268`  
**Evidence:**  
- `/admin` displays `/dark_logo.png` twice (top navbar and `AuthBrand`), stacking two logos on mobile `375px`.  
- `auth.css` at `375px` packs footer copyright text directly against `SYSTEM ONLINE`.  
- `index.css:255` (`.skeleton-shimmer`) and `Skeletons.jsx` (`bg-slate-900`, `border-slate-850`) hardcode dark navy colors regardless of Forest Green + Warm Cream light theme (`ThemeContext`).  
**Recommended solution:** Hide the second logo inside `AuthBrand` when inside `AuthLayout` (or hide on `<900px`), wrap `.auth-footer` cleanly (`flex-wrap: wrap; gap: 6px;`), and replace hardcoded `#070D19`/`bg-slate-900` loader/skeleton colors with theme CSS variables (`var(--bg-surface)`, `var(--bg-tertiary)`).  
**Verification:** Capture 375px/1440px screenshots in light and dark modes confirming single logo, clean footer wrapping, and themed skeletons.

---

### Finding ID: HG-044

**Title:** Invalid Tailwind Color Steps (`450`, `650`, `850`) & Theme Token Collisions Causing Invisible Controls  
**Category:** UI/UX / Frontend  
**Severity:** P3 (Functional visual impact in Tailwind v4)  
**Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/index.css`, `AdminBranchesTab.jsx`, `AdminPlacementMissionTab.jsx`, `AdminPlansTab.jsx`, `Skeletons.jsx`, `App.jsx`  
**Line number:** `AdminBranchesTab.jsx:1049`; `AdminPlacementMissionTab.jsx:917, 1003`; `index.css:98-120`  
**Evidence:** Multiple components use nonexistent Tailwind shades (`bg-emerald-650`, `bg-indigo-650`, `text-slate-450`, `text-slate-455`, `border-slate-850`, `dark:border-slate-850`), which emit zero CSS utilities in Tailwind v4 (`@tailwindcss/vite`). Additionally, `index.css:98-120` maps `--color-blue-500`, `--color-teal-500`, and `--color-emerald-500` to the identical `#14532D` Forest Green hex, eliminating semantic color distinction between blue/teal/emerald UI badges.  
**Recommended solution:** Replace all non-standard `*50` steps with valid Tailwind scale steps (`400`, `500`, `600`, `700`, `800`) and reserve distinct semantic tokens (`--color-brand-*`) instead of overriding Tailwind's built-in `blue-*`/`teal-*` palette.  
**Verification:** Inspect rendered CTA buttons (`Save Specialty`, `Parse with Gemini AI`) in DevTools ensuring computed `backgroundColor` is non-transparent.

---

### Finding ID: HG-032

**Title:** Missing SEO Metadata, Canonical Tags, `robots.txt`, `sitemap.xml` & Proper 404 Handling  
**Category:** SEO  
**Severity:** P2  
**Confidence:** Confirmed (`index.html`, `public/`, `App.jsx` & Playwright DOM)  
**Affected file:** `HireGrid_WebVersion/hire_grid/index.html:1-54`, `hire_grid/public/`, `hire_grid/src/App.jsx:164`  
**Line number:** `index.html:8`; `App.jsx:164`  
**Evidence:** `index.html` contains only `<title>HireGrid</title>` (`metaDescription: None` confirmed by Playwright), lacks Open Graph (`og:*`), Twitter Card tags, canonical `<link>`, and structured data; `public/` has zero `robots.txt` or `sitemap.xml`; and `<Route path="*">` silently redirects to `/` instead of displaying a 404 route.  
**Problem:** Search engines and social link previews receive minimal context, and non-existent paths silently redirect instead of returning clear "Not Found" feedback.  
**Impact:** Poor organic discoverability and broken share cards for public landing/entry URLs.  
**Recommended solution:** Add `<meta name="description">`, canonical URLs, Open Graph/Twitter tags in `index.html`, add `robots.txt` & `sitemap.xml` in `public/` (disallowing `/admin*`, `/student-dashboard`, `/content-manager-dashboard`), and render a dedicated 404 view for `<Route path="*">`.  
**Verification:** Inspect rendered HTML `<head>` metadata and `http://localhost:PORT/robots.txt` + `/sitemap.xml`.

---

### Finding ID: HG-046

**Title:** Render-Blocking External Google Fonts `@import` Without Local Fallback Metrics  
**Category:** UI/UX / Performance  
**Severity:** P3  
**Confidence:** Confirmed  
**Affected file:** `HireGrid_WebVersion/hire_grid/src/index.css`  
**Line number:** `1`  
**Evidence:** `@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono...')` triggers synchronous CSS fetches and logs `ERR_NAME_NOT_RESOLVED` in offline/restricted networks.  
**Recommended solution:** Self-host font WOFF2 assets (or move to `<link rel="preconnect">` + non-blocking font loading with `font-display: swap`).
