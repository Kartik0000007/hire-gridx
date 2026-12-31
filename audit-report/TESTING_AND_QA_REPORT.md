# HireGrid_WebVersion — Testing & Quality Assurance Report (`TESTING_AND_QA_REPORT.md`)

**Audit Date:** 2026-12-28  
**Scope:** Existing test suites across `hire_grid/`, `hire_grid_backend/tests/`, `HireGridX/`, and CI test steps in `.github/workflows/`.

---

## 1. Existing Test Infrastructure & Execution Results

| Target | Test Files Present | Declared Framework | Non-Destructive Execution Result | Notes / Gaps |
|---|---|---|---|---|
| **Frontend (`hire_grid`)** | **0 test files** (`*.test.*`, `*.spec.*` empty) | None (Web CI attempts `npx jest`, which isn't installed) | Failed lint/build (`oxlint`: 4 errors, 195 warnings; `vite build`: 4 parse errors) | 0% unit, component, hook, accessibility, or E2E Playwright coverage in repo. |
| **Backend (`hire_grid_backend`)** | `tests/cm_rbac_platform.test.js` (59 lines) | Custom `node:assert` script | **PASSED (5/5 assertions)** during audit (`node tests/cm_rbac_platform.test.js`) | Pure unit logic only; did NOT catch `!user` or omitted `platform` fail-open bugs (`HG-009`). |
| **Backend (`hire_grid_backend`)** | `tests/rbac_security.test.js` (82 lines) | Custom `node:assert` + `node:http` + `fetch` | **NOT EXECUTED** (safety rule: Test 3 hits `GET /api/admin_users` against configured `.env` DB, which may point to live Neon DB) | Covers 8 RBAC status checks cleanly, but mixes DB-free 403 checks with a real DB query and misses `/admin/revision-questions*` (`HG-008`). |
| **Backend (`hire_grid_backend`)** | `tests/platform_control.test.js`, `e2e_platform_flow.test.js`, `phase7_8_reproducible_debug.test.js` | Custom `node` scripts | **NOT EXECUTED** (require active PostgreSQL DB + mutate state) | `jest` (29.7.0) and `supertest` (7.3.2) are installed in `package.json` but **unused**. |
| **Backend (`test_init.js`)** | `test_init.js` (1,038 lines) | Standalone script | **SYNTAX ERROR** (`node --check` failed at line 673: `missing ) after argument list`) | Script cannot execute. |
| **Mobile (`HireGridX`)** | Standard Flutter test config (`flutter_test`) | Flutter | Not executed (Flutter SDK not invoked; `mobile-ci.yml` masks failures via `|| echo`) | Cross-platform `DioClient` contracts untested against backend mocks. |

---

## 2. Critical Test Coverage Gap Matrix (`HG-026`)

| Critical Workflow | Automated Tests | Gap Assessment |
|---|---|---|
| Student Signup, Login, Google OAuth, Device-Limit & Logout | **None** | Missed crashing `logout()` (`authRepo.incrementTokenVersion` missing), client `?platform=app` bypass, and dead `token_version` middleware check (`HG-005`). |
| Stored XSS / SVG & Mermaid Question Rendering | **None** | Missed unsanitized `SvgDiagram.jsx:136` and Mermaid `securityLevel: "loose"` (`HG-003`). |
| Storage Local Upload Validation & Deletion Traversal | **None** | Missed `fileSize` omission bypass, broken WebP magic bytes, and path traversal risk (`HG-004`). |
| Paid Plan Access Control & Razorpay Webhook / Checkout | **None** | Missed `startRevisionTest` paywall bypass (`HG-006`), `PackagePreviewView` 400 mismatch & stale cache (`HG-013`). |
| Exam Timer, Submission, Re-Attempt XP & Review | **None** | Missed expired-exam submit acceptance, XP delta abuse (`HG-007`), `_question_order` strip, and `BIGINT` `Invalid Date` bug (`HG-014`). |
| Admin / Content Manager RBAC & UI Forms | Partial (`rbac_security`, `cm_rbac_platform`) | Missed unprotected `/admin/revision-questions*` (`HG-008`), `"super_admin"` lockout (`HG-017`), `AdminAuth` locked button (`HG-015`), and unreachable tabs (`HG-018`). |
| Frontend Build & Lint CI Gates | Broken (`|| echo` in CI) | 4 fatal JS/JSX syntax errors merged into repository (`HG-002`, `HG-011`). |

---

## 3. Recommended Testing Strategy (`HG-026` Remediation)

1. **Immediate CI Gates:** Fail PRs strictly on `oxlint`, `vite build`, `node --check src/**/*.js`, and `npm audit --omit=dev --audit-level=high` (removing all `|| echo` masks).
2. **Backend Integration Harness (Jest + Supertest + Isolated Docker Postgres / Test Schema):** Separate pure unit tests from DB-backed integration tests using ephemeral test schemas reset per suite, adding security regression tests for `HG-004`–`HG-009` and `HG-012`–`HG-014`.
3. **Frontend Component & E2E Tests (Vitest + Testing Library + Playwright):** Test `AuthInput` accessibility, `AdminAuth` validation lock, XSS sanitization in `SvgDiagram`/`MathText`, student exam flow, and mobile viewport overflow in CI.
