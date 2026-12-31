# 03 — Responsive Design Audit

**Scope:** `HireGrid_WebVersion/hire_grid/` (Auth, Student, Content Manager, Super Admin layouts, CSS media queries, Tailwind breakpoints) and `HireGrid_WebVersion/HireGridX/lib/` (Mobile adaptive & orientation handling).  
**Required Viewports:** `320px`, `375px`, `390px`, `430px`, `768px`, `1024px`, `1280px`, `1440px`, `1920px` + landscape layouts.  
**Verification Boundary:**
- **Static CSS / Tailwind / Layout Analysis:** **EXECUTED** across `auth.css`, `student.css`, `index.css`, and all JSX/Dart layout components (exact geometry math and breakpoint mismatches documented below).
- **Live Browser / Rendered Viewport Screenshots & DOM `scrollWidth > innerWidth` Checks:** **`NOT VERIFIED`** — `hire_grid/node_modules` and `hire_grid/dist` are absent, npm registry access returned `403 Forbidden`, and `flutter` SDK is not installed locally.

---

## 1. Viewport-by-Viewport Audit Matrix

| Viewport | Auth (`/`, `/admin`) | Student Portal (`/student-dashboard`) | Admin & CM Consoles (`/admin-dashboard`, `/content-manager-dashboard`) | Mobile App (`HireGridX`) | Browser Status |
|---|---|---|---|---|---|
| **320px** (Small Mobile) | **FAIL (Confirmed Static):** 6 OTP inputs (`6×48px + 5×10px = 338px`) exceed `.auth-card` inner width (`320 - 24 - 32 = 264px`) by **74px** (`StudentAuth.jsx:354-386`). `.auth-features` hidden `<480px`. | **FAIL / DEGRADED (Confirmed Static):** Search bar hidden (`hidden sm:block`, `StudentHeader.jsx:47`) leaving zero search UI. Exam header buttons/anti-cheat badge wrap tightly; Question Navigator drawer (`max-w-[360px]`) hits 100% width with tight `grid-cols-5` (`~45px` cells). | **FAIL (Confirmed Static):** `w-screen` (`AdminDashboard.jsx:310`, `ContentManagerDashboard.jsx:289`) + header search container `w-64` (`256px`) + toggle + ThemeToggle (`56px`) + avatar + padding (`~440px` min total width) **overflows 320px by ~120px**. `PlatformFilterTabs` (`w-fit`, no `flex-wrap`) can overflow. | **Applicable (Native):** `StatCardMini` 3-column row (`dashboard_screen.dart:210`) compresses each card to `~88px` width (`320 - 40 - 16 = 264 / 3`). | `NOT VERIFIED` (live render) |
| **375px** (Standard Mobile) | **FAIL (Confirmed Static):** OTP row (`338px`) exceeds `.auth-card` inner width (`375 - 24 - 32 = 319px`) by **19px**. | **DEGRADED (Confirmed Static):** Global search hidden (`<640px`). Header `StudentHeader` fits Streak pill + ThemeToggle + Avatar tightly (`~18px` gap margin). | **FAIL (Confirmed Static):** Header `w-64` search + right controls (`~440px` min) **overflows 375px by ~65px**. Drawers (`p-8`) leave narrow content strips. | Baseline mobile target; `ExamScreen` `GridView` bottom sheet overflows if >20 questions. | `NOT VERIFIED` |
| **390px** (Modern Mobile) | **FAIL (Confirmed Static):** OTP row (`338px`) exceeds `.auth-card` inner width (`390 - 24 - 32 = 334px`) by **4px**. | **DEGRADED (Confirmed Static):** Global search hidden (`<640px`). | **FAIL (Confirmed Static):** Header `w-64` search + right controls (`~440px` min) **overflows 390px by ~50px**. | Baseline mobile target; `AppShellScreen` bottom nav fits 5 items cleanly. | `NOT VERIFIED` |
| **430px** (Large Mobile) | **PASS (Static):** OTP row (`338px`) fits inside `374px` card inner width (`auth.css:674-696`). | **DEGRADED (Confirmed Static):** Global search still hidden (`hidden sm:block` hides up to `639px`). | **FAIL (Confirmed Static):** Header `w-64` search + right controls (`~440px` min) **clips/overflows by ~10px**. | Fits cleanly in portrait; landscape blocked by `main.dart:19-22`. | `NOT VERIFIED` |
| **768px** (Tablet Portrait) | **PASS (Static):** `auth-main` switches from column to 2-column split above `720px` (`auth.css:640`), though `440px` card + `40px` gap + `48px` padding leaves only `~240px` for `AuthBrand` hero (`clamp(38px,5.5vw,62px)` = `42px` heading `ENGINEERING` may approach edge). | **FAIL (Confirmed Static):** `StudentDashboard.jsx:224,236` sets `isMobile = window.innerWidth < 768` (`false` at `768px`) and `sidebarOpen = window.innerWidth >= 768` (`true` at `768px`), while `StudentSidebar.jsx:31` uses `lg:` (`1024px`) for sticky mode! On `768px` load, fixed sidebar overlaps the left `256px` of the screen **with NO mobile backdrop**! | **PASS / MIXED (Static):** `AdminDashboard` uses `lg:` (`1024px`) correctly (`isMobile < 1024`); `ContentManagerDashboard:299` uses `md:` (`768px`) sticky sidebar (`w-64` = `256px`), leaving `512px` for content + `w-80` (`320px`) header search. | Tablet layout uses single-column phone layout (no adaptive tablet grid/rail); **landscape blocked** (`main.dart:19-22`). | `NOT VERIFIED` |
| **1024px** (Tablet Landscape / Small Laptop) | **PASS (Static):** `auth.css:620` hides `.auth-illustration` `<=1100px`; 2-column student & operator layouts fit comfortably. | **PASS (Static):** `lg:sticky` sidebar (`256px` or `80px`) + `StudentDashboardView` 12-col grids (`8+4`, `5+3+4`, `4+4+4`). | **PASS (Static):** `AdminDashboard` `lg:` sidebar (`256px`) + `5`-col KPI grid (`lg:grid-cols-5`) fits, though `AdminOverviewTab` donut + legend (`h-40 w-40` + legend) is compact inside `lg:col-span-1` (`~230px` wide). | Landscape blocked on Android/iOS (`DeviceOrientation.portraitUp/Down`). | `NOT VERIFIED` |
| **1280px** (Laptop) | **PASS (Static):** 3-column `/admin` (`Brand + Card + Illustration`) fits within `max-width: 1400px`. | **PASS (Static):** Full 12-col layout + `max-w-7xl` container. | **PASS (Static):** `AdminOverviewTab` 5-col KPI + `ContentManagerDashboard` `xl:grid-cols-6` KPI row render at full density. | N/A | `NOT VERIFIED` |
| **1440px** (Desktop) | **PASS (Static):** Centered within `1200px`/`1400px` max-width. | **PASS (Static):** Centered `max-w-7xl` (`1280px`) inside `std-content-scroll`. | **PASS (Static):** Balanced grid spacing; `w-screen` safe unless vertical scrollbar causes `100vw` > `100%` overflow. | N/A | `NOT VERIFIED` |
| **1920px** (Large Desktop) | **PASS (Static):** `auth-main--student` (`1200px`) / `auth-main--operator` (`1400px`) remain nicely centered. | **PASS (Static):** `max-w-7xl` prevents ultra-wide line lengths; `StudentProfileView`/`StudentFeedbackView` (`max-w-lg`) stay centered. | **WARN (Static):** `w-screen` (`100vw`) on Windows with visible vertical scrollbars or zoom can exceed `100%`; `max-w-7xl` keeps main content centered. | N/A | `NOT VERIFIED` |

---

## 2. Confirmed Static Responsive Defects & Component-Level Fixes

### Defect `RESP-M3-01` — OTP Input Row Overflow (`320px`, `375px`, `390px`)
- **Location:** `hire_grid/src/pages/student/StudentAuth.jsx:354-386`
- **Root Cause:** Six `<input>` boxes each hardcode `style={{ width: "48px", height: "54px" }}` inside a flex container with `gap: "10px"` (`6 × 48 + 5 × 10 = 338px`), without wrapping or responsive sizing. Inside `.auth-card` at `<=480px` (`padding: 24px 16px`) and `.auth-main` (`padding: 16px 12px`), inner width is `264px` at `320px`, `319px` at `375px`, and `334px` at `390px`.
- **Exact Fix:** Replace inline pixel widths with responsive Tailwind/CSS sizing:
  ```jsx
  <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5 max-w-[330px] mx-auto my-4" onPaste={handleOtpPaste}>
    {otpValue.map((digit, idx) => (
      <input
        key={idx}
        className="w-full aspect-[48/54] min-w-0 max-w-[48px] text-center text-lg sm:text-2xl font-bold rounded-xl ..."
      />
    ))}
  </div>
  ```

### Defect `RESP-M3-02` — Admin & Content Manager Header Overflow (`320px`–`430px`) & `w-screen`
- **Location:** `hire_grid/src/pages/admin/AdminDashboard.jsx:310,327` and `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:289,438`
- **Root Cause:**
  1. Root container uses `w-screen` (`100vw`) instead of `w-full`, which triggers horizontal overflow on browsers/OS with non-overlay scrollbars.
  2. Header `<div className="relative w-64 sm:w-80 md:w-96">` forces `256px` width on mobile alongside the hamburger button, `ThemeToggle` (`56px`), user avatar (`32px`), gaps, and `px-5` (`40px`), totaling `~440px` minimum width.
- **Exact Fix:**
  1. Replace `w-screen` with `w-full overflow-x-hidden`.
  2. Change header left wrapper to `flex items-center gap-2 sm:gap-3 flex-1 min-w-0` and search container to `relative flex-1 max-w-md min-w-0` (or collapsible search icon toggle below `sm:`), adding `shrink-0` on the right controls.

### Defect `RESP-M3-03` — Student Tablet `768px` Sidebar Breakpoint Mismatch
- **Location:** `hire_grid/src/pages/student/StudentDashboard.jsx:224,236,243` vs `hire_grid/src/components/student/StudentSidebar.jsx:31`
- **Root Cause:** `StudentDashboard.jsx` initializes `isMobile` with `window.innerWidth < 768` (`224`) and `sidebarOpen` with `window.innerWidth >= 768` (`236`), whereas the `resize` listener checks `window.innerWidth < 1024` (`243`) and `StudentSidebar` switches between `fixed` overlay and `lg:sticky` at `1024px`. At `768px` initial load, `sidebarOpen` is `true` while `isMobile` is `false`, so the fixed drawer covers the left `256px` with no backdrop and no auto-collapse.
- **Exact Fix:** Standardize all three checks to `1024` (`lg` breakpoint):
  ```js
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (window.innerWidth < 1024) return false;
    const saved = localStorage.getItem("studentSidebarOpen");
    return saved !== null ? JSON.parse(saved) : true;
  });
  ```

### Defect `RESP-M3-04` — Student Search Hidden Below `640px` (`320px`–`430px`)
- **Location:** `hire_grid/src/components/student/StudentHeader.jsx:47`
- **Root Cause:** `<form onSubmit={handleSearchSubmit} className="relative w-full max-w-md hidden sm:block">` hides search entirely on `320px`, `375px`, `390px`, and `430px` viewports.
- **Exact Fix:** Render a mobile search icon button (`sm:hidden`) that toggles an expandable search bar row below the header (once `onSearch` is wired in `StudentDashboard.jsx`).

### Defect `RESP-M3-05` — Overflowing Filter Tabs & Inconsistent Console Breakpoints
- **Location:** `hire_grid/src/components/admin/PlatformSelector.jsx:96`, `hire_grid/src/pages/admin/ContentManagerDashboard.jsx:299`
- **Root Cause:** `PlatformFilterTabs` uses `w-fit` without `flex-wrap` or `overflow-x-auto max-w-full`, risking horizontal push on `320px` screens; `ContentManagerDashboard` uses `md:` (`768px`) for sidebar persistence while `AdminDashboard` and `StudentSidebar` use `lg:` (`1024px`).
- **Exact Fix:** Add `flex-wrap max-w-full` to `PlatformFilterTabs` and align `ContentManagerDashboard` sidebar breakpoint to `lg:` (`1024px`) so `768px` tablet portrait has full content width.

### Defect `RESP-M3-06` — Mobile (`HireGridX`) Portrait Lock & Unbounded Exam Palette Bottom Sheet
- **Location:** `HireGridX/lib/main.dart:19-22`, `HireGridX/lib/features/exam/exam_screen.dart:154`
- **Root Cause:**
  1. `SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp, DeviceOrientation.portraitDown])` disables landscape layouts across all phones and tablets.
  2. `_showQuestionPaletteBottomSheet` places `GridView.builder(shrinkWrap: true, ...)` directly inside `Column(mainAxisSize: MainAxisSize.min)` without `Flexible` + scroll/height constraint, causing RenderFlex overflow on exams with >20–25 questions or short viewports.
- **Exact Fix:**
  1. Allow landscape orientations (or responsive `LayoutBuilder` grids) on tablets/exams where appropriate.
  2. Wrap the palette `GridView.builder` in `Flexible(child: SingleChildScrollView(...))` or remove `shrinkWrap: true` inside `ConstrainedBox(maxHeight: MediaQuery.of(context).size.height * 0.55)` with `Expanded(child: GridView.builder(...))`.

### Defect `RESP-M3-07` — Cramped Slide-Out Drawers & Long Unbreakable Text on `320px`–`375px`
- **Location:** `AdminPaymentRequestsTab.jsx:255`, `AdminDeviceRequestsTab.jsx:150`, `AdminFeedbacksTab.jsx:155`, `AdminUsersTab.jsx:880`
- **Root Cause:** Slide-out drawers use `p-8` (`64px` horizontal padding) on `max-w-lg w-full`, leaving only `256px` width on `320px` screens, and `AdminOverviewTab` donut chart (`h-40 w-40` side-by-side `flex-row` at `466`) squeezes legend percentages at narrow widths.
- **Exact Fix:** Use `p-5 sm:p-8` on drawers and `flex-col sm:flex-row` on the `AdminOverviewTab` donut + legend container.

---

## 3. Touch Targets, Sticky/Scroll, Images & Forms Summary

- **Forms:** Auth & Student forms generally stack cleanly (`grid-cols-1 md:grid-cols-2`), except OTP boxes (`RESP-M3-01`) and `AdminPaymentRequestsTab` / `AdminPlansTab` wizards (`grid-cols-2` review summaries at `320px` lack `sm:` prefix, e.g., `AdminPlansTab.jsx:605`).
- **Sticky / Scroll:** `.std-layout` and `.std-main-wrapper` (`student.css:54-75`) use `height: 100dvh; overflow: hidden` with `.std-content-scroll { overflow-y: auto; }` — good sticky header behavior without double body scrollbars, though `AdminDashboard` & `ContentManagerDashboard` should drop `w-screen`.
- **Images & Diagrams:** `SvgDiagram.jsx:35,134,143` applies `overflow-x-auto w-full [&>svg]:max-w-full [&>svg]:h-auto` and `object-contain`, preventing wide diagrams from blowing out mobile viewports.
- **Touch Targets:** Small `20x20px` / `16x16px` icon buttons (`AdminOverviewTab:640`, `AdminSettingsTab:126`, `AdminPlansTab:441`) fail mobile ergonomics on touchscreens (`320px`–`768px`) as well as WCAG 2.2 SC 2.5.8 (detailed in `09-accessibility-audit.md`).
