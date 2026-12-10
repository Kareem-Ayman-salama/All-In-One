# Phase 1.2 — End-to-End Test Report

## 1. Execution Environment Distinction (Zero Fabrication Policy)

This report strictly separates **Executed Mock-Backed Frontend Browser E2E** from **Live Full-Stack Laravel + PostgreSQL + Redis E2E**:

| E2E Layer | Environment | Status |
|---|---|---|
| **Frontend Browser E2E (Playwright Chromium)** | Vite Dev Server (`http://localhost:3000`, `VITE_USE_MOCK_API=true`) | **EXECUTED & PASS (Post-Fix)** |
| **Live Full-Stack E2E (React + Laravel 13 + PostgreSQL 17 + Redis)** | Requires PHP 8.3, PostgreSQL 17, Redis | **NOT EXECUTED** (unavailable in container) |

---

## 2. Executed Browser E2E Flows (Playwright Chromium)

1. **Public Discovery & Responsive Marketplace Flow**:
   - Navigated `/`, `/courses`, `/academies`, `/courses/nahw-from-foundations-to-mastery/journey`, `/login`, `/create-account` across all 8 viewports (`360x800` through `1920x1080`).
   - Verified `0px` horizontal overflow, `0` broken images, `0` dead `#` links, and clean AR RTL / EN LTR rendering.
2. **Super Admin Portal & Accessible Modal Flow**:
   - Signed in via demo instant button (`super@ain.test`) -> landed on `/super-admin/dashboard`.
   - Verified Dark Mode Help Center readability (`rgba(0,0,0,0)` background, `rgb(212,212,216)` ink), `<Sun>` icon + `aria-pressed="true"`.
   - Opened **New Tenant** modal -> verified `role="dialog"`, `aria-modal="true"`, `aria-labelledby="_r_0_"` -> pressed `Escape` -> confirmed modal closed cleanly (`open: false`).
3. **Multi-Workspace Switching & Corporate Tenant Isolation Flow**:
   - Signed in as `admin@techcorp.test` -> landed on `/workspaces` showing both `TechCorp Egypt (Company)` and `Elite Academy (Academy)`.
   - Opened `TechCorp Egypt` -> verified corporate sidebar filtered from `21` items down to `10` corporate-relevant items (`Dashboard`, `Content library`, `Members`, `Invitations`, `Rooms`, `Internal chat`, `Reports & Exports`, `Analytics`, `Notifications`, `Settings`) with `0` academic-only items (`BUG-1209`).
4. **Enrolled Student Portal Flow**:
   - Signed in as `student@ain.test` -> landed on `/end-user/home`.
   - Navigated `/end-user/rooms` (`1280x720` EN Dark & `360x800` AR Dark), `/end-user/assignments`, `/end-user/quizzes`, `/end-user/files`, `/end-user/settings`.
   - Verified `cardBg === "rgb(11, 11, 11)"` in Dark Mode (`BUG-1208`, `BUG-1212`), zero fabricated counts (`BUG-1210`), and **`0` console errors** on `/end-user/files` (`BUG-1213`).

---

## 3. Required External Staging Full-Stack E2E Scenarios (Pending Execution)

Before releasing to production, execute the following against a real Laravel + PostgreSQL 17 + Redis staging stack:
1. Real registration -> email OTP verification -> Sanctum token issuance -> concurrent `401` refresh token rotation (`BUG-1201` single-flight verification).
2. Academy creation -> Super Admin approval -> Course + Batch creation -> Student public booking -> Payment confirmation -> Enrollment activation -> Capacity lock check.
3. Instructor Quiz creation -> Student Quiz attempt -> Server-side grading (verifying answer keys never leak to client responses) -> Certificate issuance.
4. QR Attendance session creation -> Student check-in -> Guardian read-only attendance view (verifying cross-student IDOR returns `403`).
5. Protected content view-session issuance -> Moving watermark audit log persistence -> Cross-tenant access denial (`403`).
