# 10 — SEO & Discoverability Audit

**Scope:** `HireGrid_WebVersion/hire_grid/` (`index.html`, `vercel.json`, `public/`, `src/App.jsx`, `StudentAuth.jsx`, `AdminAuth.jsx`, and private authenticated routes).  
**Live Search Console / HTTP Header / Crawler Verification:** `NOT VERIFIED` (no live production deployment crawl or local server execution performed in audit-only mode; findings below are grounded in static inspection of `index.html`, `vercel.json`, `public/`, and React Router definitions).

---

## 1. Strict Separation: Public Pages vs. Private Authenticated Dashboards

| Route | Exposure Classification | Indexing Goal | Current State |
|---|---|---|---|
| `/` (`StudentAuth`) | **Public Landing / Auth** | **Indexable** (if public acquisition/brand discoverability is desired) | Missing meta description, OG/Twitter tags, canonical link, structured data, and SSR/static marketing copy; renders empty spinner pre-hydration. |
| `/admin` (`AdminAuth`) | **Public Operator Portal** | **Should be `noindex, nofollow`** (avoid search indexing of staff login) | Served same `index.html` without `noindex` meta or `X-Robots-Tag`; linked directly from `/` via `"श्री हरिवंश 💚"` (`StudentAuth.jsx:311-323`). |
| `/student-dashboard` | **Private Authenticated** | **`noindex, nofollow`** (auth-gated) | Client-side redirect to `/` if unauthenticated (`ProtectedStudent`), but initial HTML returns `200 OK` via `vercel.json` rewrite with no `X-Robots-Tag` or `robots.txt` `Disallow`. |
| `/placement-mission` | **Private Authenticated** | **`noindex, nofollow`** (auth-gated) | Same as above. |
| `/admin-dashboard` | **Private Authenticated** | **`noindex, nofollow`** (admin-only) | Same as above. |
| `/content-manager-dashboard` | **Private Authenticated** | **`noindex, nofollow`** (staff-only) | Same as above. |
| Unknown paths (`/*`) | **Non-existent URLs** | **HTTP 404 / Noindex** | `vercel.json:2-7` rewrites all paths to `/index.html` (`200 OK`) and `App.jsx:161` redirects `*` to `/`, creating **soft 404s**. |

---

## 2. Public-Page SEO Audit (`/`, `/admin`, `index.html`, `public/`, `vercel.json`)

### 2.1 Missing Core Metadata & Social Sharing Tags (`SEO-M3-01`)
Inspection of `hire_grid/index.html:1-54` confirms:
- **Title Tag (`index.html:9`)**: Static generic `<title>HireGrid</title>` across all routes (never updated dynamically per route; brand mismatch between `<title>HireGrid</title>` and UI `"HireGridX"`).
- **Meta Description**: **Missing** (`<meta name="description" ...>` absent).
- **Canonical URL**: **Missing** (`<link rel="canonical" ...>` absent).
- **Open Graph (`og:*`) & Twitter Card (`twitter:*`)**: **All missing** (`og:title`, `og:description`, `og:type`, `og:url`, `og:image`, `twitter:card`). Sharing `/` on LinkedIn, WhatsApp, or X yields no rich preview card.
- **Structured Data (JSON-LD)**: **Missing** (`Organization` / `WebApplication` / `EducationalOrganization` schema absent).
- **Positive baseline**: `<html lang="en">` (`index.html:2`), `<meta charset="UTF-8" />`, `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`, and favicon links (`/favicon.png`, `/favicon.ico`) are present.

### 2.2 Missing `robots.txt`, `sitemap.xml` & Soft-404 Handling (`SEO-M3-02`)
Verified via `Test-Path` on `hire_grid/public/`:
- `hire_grid/public/robots.txt`: **Absent** (`False`). Search crawlers have no `Sitemap:` pointer and no `Disallow:` guidance for `/admin`, `/admin-dashboard`, `/content-manager-dashboard`, `/student-dashboard`, or `/placement-mission`.
- `hire_grid/public/sitemap.xml`: **Absent** (`False`).
- `vercel.json:2-7`: Global catch-all rewrite `{ "source": "/(.*)", "destination": "/index.html" }` combined with `App.jsx:161` (`<Route path="*" element={<Navigate to="/" replace />} />`) causes every mistyped or non-existent URL to serve `200 OK` and redirect to `/` (soft 404).

### 2.3 SPA Client-Side Rendering Crawlability & Internal Linking (`SEO-M3-03`)
- `index.html:46-50` renders only `<div class="pre-boot-shell"><div class="pre-boot-spinner"></div></div>` until `src/main.jsx` executes. Non-JS crawlers and link-preview bots see zero textual content, zero headings, and zero product context.
- `AuthBrand.jsx:113` renders `"ENGINEERING COMMAND CENTER"` inside `<div className="auth-hero"><span>` rather than an `<h1>`, while `StudentAuth.jsx:445` uses `<h1>Student Sign In</h1>` (not keyword-aligned with placement preparation / engineering assessments).
- `StudentAuth.jsx:311-323` embeds `<a href="/admin" title="Operator Portal">श्री हरिवंश 💚</a>` in the public navbar — non-descriptive anchor text pointing search crawlers directly to the staff login portal (`/admin`).
- **Assets & Caching (`vercel.json:8-35`)**: `Cache-Control: public, max-age=31536000, immutable` on `/assets/(.*)` and `no-cache, no-store, must-revalidate` on `/index.html` are properly configured for Vite hashed bundles and Core Web Vitals asset caching.

---

## 3. Private Authenticated Dashboards Audit (`/student-dashboard`, `/placement-mission`, `/admin-dashboard`, `/content-manager-dashboard`)

- **Access Gating (`App.jsx:20-48`)**: Protected wrappers (`ProtectedStudent`, `ProtectedAdmin`, `ProtectedContentManager`) check JWT presence/expiry and role in `localStorage` and redirect unauthenticated visitors to `/` or `/admin`.
- **Crawl-Blocking Gaps**:
  1. `vercel.json` contains **no `X-Robots-Tag: noindex, nofollow`** headers for `/admin`, `/student-dashboard`, `/placement-mission`, `/admin-dashboard`, or `/content-manager-dashboard`.
  2. `robots.txt` does not disallow these private paths.
  3. Because `vercel.json` rewrites all routes to `/index.html`, search bots hitting `/admin-dashboard` or `/student-dashboard` receive `200 OK` HTML with `<title>HireGrid</title>` and no `noindex` meta tag before JS redirects.
- **Note**: Do **not** include private authenticated URLs in `sitemap.xml`; keep `robots.txt` `Disallow:` rules + `X-Robots-Tag: noindex, nofollow` headers in `vercel.json` for private routes and `/admin` (note: if `robots.txt` blocks crawling, `X-Robots-Tag` / `<meta name="robots" content="noindex">` on `/admin` ensures it is never indexed even if linked externally).

---

## 4. Prioritized SEO Recommendations

1. **P1 (`SEO-M3-02`) — Add `robots.txt`, `sitemap.xml`, and `X-Robots-Tag: noindex, nofollow` Headers**:
   - Create `public/robots.txt` allowing `/` and disallowing `/admin-dashboard`, `/content-manager-dashboard`, `/student-dashboard`, `/placement-mission` (plus `Sitemap: https://<domain>/sitemap.xml`).
   - Add `X-Robots-Tag: noindex, nofollow` in `vercel.json` `headers` for `/admin`, `/student-dashboard`, `/placement-mission`, `/admin-dashboard`, and `/content-manager-dashboard`.
   - Replace `<Route path="*" element={<Navigate to="/" replace />} />` with a dedicated `NotFound` view featuring a `<meta name="robots" content="noindex">` tag.
2. **P2 (`SEO-M3-01`) — Complete Public Metadata & Consistent Brand Title**:
   - Update `index.html` with `<title>HireGridX — Engineering Placement & Exam Preparation Platform</title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph (`og:*`), Twitter Card (`twitter:*`), and `WebApplication` JSON-LD.
   - Update route titles via `document.title` (or `react-helmet` / React 19 `<title>` metadata hoisting).
3. **P2 (`SEO-M3-03`) — Semantic Public Content & Remove `/admin` Navbar Link**:
   - Remove the `<a href="/admin">श्री हरिवंश 💚</a>` anchor from `StudentAuth.jsx:311-323`.
   - Make `AuthBrand` hero heading semantic (`<h1>` or `<h2>` paired with keyword-rich `<h1>`) and consider pre-rendering `/` (or static fallback `<noscript>`/landing section) so crawlers index product capabilities without waiting for JS.
