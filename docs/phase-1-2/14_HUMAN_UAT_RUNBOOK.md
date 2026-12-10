# Phase 1.2 — Human UAT Runbook

This runbook defines the structured real-user acceptance protocol to be executed on the **staging VPS** (connected to real Laravel 13, PostgreSQL 17, Redis, and production-mode React build with `VITE_USE_MOCK_API=false` and `VITE_SHOW_DEMO_ACCOUNTS=false`) before approving production launch.

---

## 1. Required Participant Personas

| Persona | Recommended Count | Primary Device & Language |
|---|---:|---|
| **Academy Owner / Manager** | 2 | Desktop (`1366x768` / `1440x900`), Arabic RTL |
| **Independent / Academy Instructor** | 2 | Laptop (`1280x720`) + Mobile (`390x844`), Arabic RTL & English LTR |
| **Enrolled Student** | 3 | Android Mobile (`360x800`) + iPhone (`390x844`), Arabic RTL (Light & Dark Mode) |
| **Parent / Guardian** | 2 | Mobile (`360x800` / `390x844`), Arabic RTL |
| **Corporate Workspace Admin** | 1 | Desktop (`1440x900`), English LTR & Arabic RTL |
| **Platform Super Admin** | 1 | Desktop (`1440x900`), Arabic RTL & English LTR |

---

## 2. UAT Test Scenarios & Pass Criteria

### Track A — Academy Owner & Super Admin Onboarding
1. Register a new Academy workspace via `/register-company?type=academy` and verify email OTP.
2. Super Admin reviews and approves the academy in `/super-admin/academyApprovals`.
3. Academy Owner completes the setup checklist, creates 1 Course + 2 Modules + 2 Lessons + 1 Open Batch (capacity = 2 seats), and publishes the course.
4. **Pass Criteria:** Course appears on `/courses` and `/academies/:slug` with accurate Arabic/English text, pricing, and remaining seat count (`2`).

### Track B — Student Discovery, Booking, Payment & Learning
1. Unauthenticated student browses `/courses` on `360x800` mobile, tries `/courses/nahw-from-foundations-to-mastery/journey`, then books a seat in the newly published batch.
2. Academy Admin confirms payment/booking; verify remaining seats decrement (`2` -> `1`) and enrollment activates.
3. Student signs in on mobile, opens `/end-user/rooms`, `/end-user/assignments` (submits file/text), `/end-user/quizzes` (completes timed quiz, verifies server-computed grade), and `/end-user/files` (verifies moving watermark & download restriction).
4. Toggle Dark Mode and Arabic/English mid-session; verify zero white-card glare, legible Help Center button, and preserved preferences on refresh.

### Track C — Attendance & Guardian Visibility
1. Instructor generates a QR attendance session in `/tenant-admin/attendance`.
2. Student checks in via QR link/code; verify attendance status flips to `present`.
3. Guardian signs in and opens `/end-user/guardianAttendance`; verify ONLY linked child's attendance appears and no upgrade CTA or unrelated student data is exposed.

### Track D — Corporate Workspace Isolation & Security
1. Corporate Admin (`type: "company"`) signs in and verifies sidebar shows ONLY corporate workspace modules (no Courses, Guardians, Quizzes, or Academy Profile).
2. Attempt direct URL navigation to another tenant's `organization_id` resource via DevTools/API; verify HTTP `403` (`TENANT_ACCESS_DENIED`).
3. Verify keyboard-only navigation (`Tab`, `Enter`, `Escape` closing all modals) and screen reader announcements (`role="alert"`, `aria-labelledby`, `aria-pressed`).

---

## 3. Recording Results
All participants must log exact timestamps, device/browser versions, task completion status (`PASS` / `FAIL` / `BLOCKED`), usability friction scores (1–5), and bug IDs in `15_HUMAN_UAT_RESULTS.md`.
