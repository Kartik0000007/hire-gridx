# 09 — WCAG 2.2 AA Accessibility Audit

**Scope:** `HireGrid_WebVersion/hire_grid/` (Public Auth, Student Portal, Exam Engine, Admin & CM Consoles) and `HireGrid_WebVersion/HireGridX/lib/` (Flutter Mobile UI).  
**Standard:** W3C WCAG 2.2 Level A & AA.  
**Verification Boundary:**
- **Static Markup, Keyboard Semantics, ARIA, Focus, Reduced Motion, Touch Targets & Token Contrast Math:** **EXECUTED** via source inspection of JSX, CSS, and Dart widgets.
- **Live Browser Computed Contrast (e.g., axe-core / DevTools), Tab-Order Screen-Reader Testing (NVDA/VoiceOver), and OS Zoom Reflow:** **`NOT VERIFIED`** — `hire_grid/node_modules` and `dist/` are absent, npm registry returned `403`, and `flutter` SDK is absent.

---

## 1. WCAG 2.2 AA Compliance Summary

| WCAG Criterion | Level | Status | Primary Evidence |
|---|---|---|---|
| **1.1.1 Non-text Content** | A | **Partial Fail** | `SvgDiagram.jsx:143` generic `alt="Question figure"`; decorative SVG icons mostly `aria-hidden` (`SecurityIllustration.jsx:14`), but `AdminNewsTab.jsx:321` uses `alt=""` cleanly while `AdminCompaniesTab:345` uses `alt="preview"`. |
| **1.3.1 Info & Relationships** | A | **Fail (`A11Y-M3-03`, `A11Y-M3-05`)** | Unassociated `<label>` elements (`htmlFor`/`id` missing) in `AuthInput`, `PasswordInput`, `StudentAuth`, `StudentProfileView`, `StudentFeedbackView`, `PremiumPurchaseView`; broken heading hierarchy (`AuthBrand` lacks `<h1>`; `StudentDashboard` non-exam views lack `<h1>`). |
| **1.4.3 Contrast (Minimum)** | AA | **Fail (`A11Y-M3-06`)** | Confirmed static failures: `auth.css` (`#6B7280` on `#1F2937` = `3.08:1`; `#B91C1C` on `#1F2937` = `2.21:1`), `StudentAuth` (`rgba(148,163,184,0.40)` ~`2.5:1`), `StudentCompaniesView`/`StudentHierarchyView` (`#FBBF24` on `#FFFFFF` = `1.67:1`), `HireGridX` `accentYellow` (`#F1F5F9` on `#FFFFFF` = `1.10:1`) and `MCQOptionTile` dark mode (`#F8FAFC` on `#DCFCE7` = `1.16:1`). Live computed contrast across all dynamic states: `NOT VERIFIED`. |
| **1.4.4 Resize Text / 1.4.10 Reflow** | AA | **Partial Fail (`RESP-M3-01`, `RESP-M3-02`)** | `320px` reflow fails on Student OTP inputs (`338px` fixed row) and Admin/CM header search (`~440px` min width). Text resize to 200%: `NOT VERIFIED` in browser. |
| **2.1.1 Keyboard** | A | **Fail (`A11Y-M3-02`, `A11Y-M3-04`)** | `PasswordInput.jsx:44` has `tabIndex={-1}` on eye toggle; clickable `<div>` cards (`StudentCompaniesView`, `StudentHierarchyView`, `StudentDashboardView`, `AdminCompaniesTab`) and `<th>` sort headers (`DataTable.jsx:111`) are non-keyboard-operable; `SortableItem.jsx:25` drag handle is a `<div>`. |
| **2.1.2 No Keyboard Trap / 2.4.3 Focus Order** | A | **Fail (`A11Y-M3-01`)** | No modal or drawer (`ConfirmDialog`, anti-cheat/branch modals, admin drawers, `showNavigator`) traps focus or restores focus on close; background content remains tabbable behind overlays. |
| **2.4.7 Focus Visible / 2.4.11 Focus Not Obscured** | AA | **Fail** | `StudentAuth.jsx:377`, `DataTable.jsx:96`, `AdminNewsTab.jsx:254`, `AdminExamsTab.jsx:161` apply `outline: none` / `outline-none` without `focus-visible:ring` fallback, hiding keyboard focus rings; `ThemeToggle.jsx:14` uses `focus:outline-none focus:ring-2` (acceptable). |
| **2.5.8 Target Size (Minimum 24×24px)** | AA | **Fail (`A11Y-M3-08`)** | `AdminOverviewTab:640,647` (`20×20px`), `AdminSettingsTab:126` (`20×20px`), `AdminPlansTab:441` (`16×16px`), `Toast:87` (`20×20px`). |
| **2.3.3 / 2.2.2 Motion & Reduced Motion** | AAA/Best Practice | **Fail (`A11Y-M3-07`)** | Only `.skeleton-shimmer` (`index.css:259`) and `.auth-card/.auth-btn/.auth-input/.auth-spinner` (`auth.css:699`) honor `@media (prefers-reduced-motion: reduce)`; Tailwind `animate-spin`, `animate-pulse`, `animate-bounce`, `animate-ping`, `.auth-nav-badge-dot`, `.auth-footer-dot`, and `motion/react` ignore it. |
| **4.1.2 Name, Role, Value** | A | **Fail (`A11Y-M3-01`, `A11Y-M3-03`)** | All dialogs/drawers omit `role="dialog"`, `aria-modal="true"`, `aria-labelledby`; `DataTable` search/pagination `<select>`/`<button>`s lack accessible names; OTP inputs lack `aria-label`; sort `<th>`s lack `aria-sort`. |
| **4.1.3 Status Messages** | AA | **Partial Fail (`A11Y-M3-07`)** | `ToastContainer` (`Toast.jsx:119`) lacks `aria-live="polite"` region wrapper (and `ToastItem` forces `role="alert"` even for info/success); `StudentAuth` and `StudentDashboard` countdown timers lack non-spammy status announcements; `StudentAuth:335,342` uses `role="alert"` / `role="status"` properly. |

---

## 2. Detailed Accessibility Findings

### `A11Y-M3-01` — Unaccessible Modal Dialogs & Slide-Out Drawers (P1)
- **Affected Files:** `ConfirmDialog.jsx:15-43`, `StudentDashboard.jsx:1441-1595,2200-2414`, `AdminUsersTab.jsx:755-1065`, `AdminPaymentRequestsTab.jsx:250-346`, `AdminDeviceRequestsTab.jsx:142-230`, `AdminFeedbacksTab.jsx:147-214`, `AdminNewsTab.jsx:395-596`, `AdminExamsTab.jsx:290-360`, `PlatformSelector.jsx:200-238`.
- **Observed Evidence:** Modals render as plain `<div>` backdrops with no `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, initial focus placement, Tab focus trap, or Escape handler (only `showNavigator` at `StudentDashboard.jsx:140` handles Escape).
- **Impact:** Screen reader users are not informed a dialog opened and can Tab behind the modal into obscured page controls.
- **Recommended Fix:** Create a shared accessible `<Modal>`/`<Drawer>` primitive (or use `@radix-ui/react-dialog` / native `<dialog>`) enforcing `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, Escape dismissal, focus trap, and focus restoration to the trigger element.

### `A11Y-M3-02` — Password Visibility Toggle Unreachable by Keyboard (P1)
- **Affected File:** `hire_grid/src/components/auth/PasswordInput.jsx:44`
- **Observed Evidence:** `<button type="button" className="auth-input-eye" onClick={...} aria-label={...} tabIndex={-1}>`
- **Impact:** Keyboard-only users cannot toggle password visibility on Student Sign In, Student Sign Up, or Operator Sign In.
- **Recommended Fix:** Remove `tabIndex={-1}` and add `:focus-visible` ring styling to `.auth-input-eye`.

### `A11Y-M3-03` — Missing Form Labels, Accessible Names & Error Associations (P1)
- **Affected Files:**
  - `AuthInput.jsx:21-36` & `PasswordInput.jsx:24-39`: `<label className="auth-label">` has no `htmlFor` matching `<input id>`.
  - `StudentAuth.jsx:354-386`: 6 OTP inputs lack `aria-label="Verification code digit 1 of 6"`, etc. Lines `502, 519`: Branch & Semester `<select>` lack `htmlFor`/`id`.
  - `StudentProfileView.jsx`, `StudentFeedbackView.jsx`, `PremiumPurchaseView.jsx`: Form `<label>`s lack `htmlFor`/`id`.
  - `DataTable.jsx:90,159,173,182`: Search `<input>`, page-size `<select>`, and Prev/Next `<button>`s have no `aria-label` or `<label>`.
  - `Toast.jsx:87`: Dismiss `<button>` containing `<X />` has no `aria-label="Dismiss notification"`.
  - `HireGridX/lib/features/dashboard/dashboard_screen.dart:74`: Avatar `InkWell` lacks `Semantics(label: 'Open Profile', button: true)`.
- **Recommended Fix:** Wire `useId()` to `htmlFor` + `id` + `aria-describedby` (for errors) in `AuthInput`, `PasswordInput`, and student forms; add `aria-label` to icon-only buttons, OTP inputs, and `DataTable` controls.

### `A11Y-M3-04` — Non-Keyboard-Operable Cards & Sortable Table Headers (P1)
- **Affected Files:** `StudentCompaniesView.jsx:67`, `StudentHierarchyView.jsx:256`, `StudentDashboardView.jsx:197-262,283`, `AdminCompaniesTab.jsx:532`, `DataTable.jsx:111-116`, `SortableItem.jsx:25`.
- **Observed Evidence:** Interactive cards use `<div onClick={...}>` with no `role="button"`, `tabIndex={0}`, or `onKeyDown`; `DataTable` uses `<th onClick={...}>` with no `<button>` or `aria-sort`.
- **Recommended Fix:** Use native `<button type="button">` for card triggers and inside `<th>` headers (`aria-sort="ascending|descending|none"`).

### `A11Y-M3-05` — Heading Hierarchy & Landmarks (P2)
- **Observed Evidence:**
  - `AuthBrand.jsx:113` renders the primary hero `"ENGINEERING COMMAND CENTER"` as `<div className="auth-hero"><span>...</span></div>`, while `AuthCard` renders `<h1>` (`StudentAuth.jsx:445`, `AdminAuth.jsx:91`).
  - `StudentDashboard.jsx` has `<header>` (`StudentHeader`) and `<aside>` (`StudentSidebar`), **but no `<main>` landmark** (`<div className="std-content-scroll">`) and **no `<h1>`** on Dashboard Overview, Companies, Hierarchy, Plans, Feedback, or Profile (they start at `<h2>` or `<h3>`!).
  - `StudentCompaniesView.jsx:144,218` jumps `<h2>` -> `<h4>` / `<h5>`; `StudentProfileView.jsx:66` jumps `<h3>` -> `<h4>` without `<h1>`/`<h2>`.
- **Recommended Fix:** Wrap student main content in `<main>`, include a visible/sr-only `<h1>` per active view, and maintain sequential `h1 -> h2 -> h3` levels.

### `A11Y-M3-06` — Static WCAG 2.2 AA Contrast Failures (P0 / P1)
Computed via sRGB relative luminance `(L1 + 0.05) / (L2 + 0.05)` (required: **>= 4.5:1** normal text, **>= 3.0:1** large text / UI components):
1. **`HireGridX` `AppColors.accentYellow` (`#F1F5F9` on `#FFFFFF`)**: **1.10:1** — FAIL (`app_colors.dart:11,55`, `stat_widgets.dart:166,227,540`, `dashboard_screen.dart:351`).
2. **`HireGridX` `MCQOptionTile` / `PaymentMethodTile` dark mode (`#F8FAFC` on `#DCFCE7`)**: **1.16:1** — FAIL (`exam_widgets.dart:28,83`, `utility_widgets.dart:153,195`).
3. **`StudentCompaniesView:264` & `StudentHierarchyView:467` light mode (`text-amber-400` `#FBBF24` on `#FFFFFF`)**: **1.67:1** — FAIL.
4. **`auth.css:29` (`--auth-error: #B91C1C` on `#1F2937`)**: **2.21:1** — FAIL.
5. **`StudentAuth.jsx:314` (`rgba(148,163,184,0.40)` on `#020c18`/`#111827`)**: **~2.5:1** — FAIL.
6. **`auth.css:27` (`--auth-text-dim: #6B7280` on `#1F2937` / `#111827`)**: **3.08:1** on `#1F2937`, **3.65:1** on `#111827` — FAIL for 10px–13px body/label text.
7. **`index.css:119` (`--color-emerald-500: #14532D` used as `text-emerald-500` on `#111827`)**: **1.84:1** — FAIL in dark mode wherever `@theme` `emerald-500` applies without `dark:text-emerald-400`.
8. *Live computed contrast across all dynamic states/hover states:* `NOT VERIFIED`.

### `A11Y-M3-07` — Motion, Reduced Motion & Live Announcements (P2)
- `ProgressCircuitLoader.jsx`, `DashboardLoader.jsx`, `ErrorBoundary.jsx`, `PlacementMissionView.jsx`, `AdminNewsTab.jsx`, `auth.css` (`.auth-nav-badge-dot`, `.auth-footer-dot`), and `motion/react` views do not respect `prefers-reduced-motion: reduce`.
- `ToastContainer` (`Toast.jsx:119`) lacks `aria-live="polite" aria-atomic="true"`, and `ToastItem` marks non-error info/success toasts `role="alert"` instead of `role="status"`.

### `A11Y-M3-08` — Sub-24px Touch Targets (P2)
- `AdminOverviewTab.jsx:640,647`: `w-5 h-5` (`20×20px`) Approve/Reject device buttons fail WCAG 2.2 SC 2.5.8 (minimum `24×24px`, recommended `44×44px`).
- `AdminSettingsTab.jsx:126`: `w-5 h-5` (`20×20px`) QR delete button.
- `AdminPlansTab.jsx:441`: `w-4 h-4` (`16×16px`) QR delete button.
- `Toast.jsx:87`: `p-0.5` + `w-4 h-4` (`20×20px`) dismiss button.
- `AdminNewsTab.jsx:367-387`: `p-1.5` + `w-4 h-4` (`28×28px`, meets 24px minimum, below 44px mobile target).
