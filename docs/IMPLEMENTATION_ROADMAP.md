# Implementation Roadmap — AIN Educational Ecosystem Evolution

**Audit Date:** 2026-12-06  
**Baseline Commit:** `8f5cf523033dfe290bb18755f93173a8b498c310` (`main`)  
**Target Stack:** React 19 + Vite (`01-Frontend-Web`), Laravel 13 + Sanctum + PostgreSQL (`02-Backend-API`), Flutter (`03-Mobile-App`), Self-Hosted Linux VPS (Nginx + PHP-FPM + PostgreSQL + Redis + Supervisor + ClamAV + S3/R2/MinIO).

> **Approval Gate Notice:** This roadmap is part of Phase 0 planning. No application source files have been modified yet. Implementation will begin only after explicit human approval of the Phase 0 audit and roadmap.

---

## 1. Guiding Architectural Principles

1. **Additive, Backward-Compatible Evolution:** Preserve `/api/v1` response envelopes and existing PostgreSQL tables so the Flutter mobile app (`03-Mobile-App`) and existing web flows never break.
2. **Security & Truthfulness First:** Fix verified high-severity authorization flaws, runtime crashes, Rules of Hooks bugs, and fabricated UI metrics before adding new capabilities.
3. **Preserve Approved Identity:** Keep `#16458F`, Arabic RTL / English LTR parity, Dark/Light themes, and working academy/corporate multi-tenancy.
4. **Clear Demo vs Production Boundary:** Gate demo accounts, demo role switcher, and sample previews behind explicit configuration flags (`VITE_DEMO_MODE`, seeded reference academy flags).
5. **VPS-Ready Operations:** Replace Railway assumptions (`php artisan serve`, `*.up.railway.app` CSP) with production Nginx + PHP-FPM + Redis + Supervisor + automated backups.

---

## 2. Prioritized Implementation Phases

### Phase 1 — Critical Security, Bug Fixes & Truthful UI Cleanup (P0 — Week 1)
**Goal:** Eliminate every verified security vulnerability, crash, broken API call, and fabricated UI metric without altering visual identity.

- **Backend (`02-Backend-API`):**
  - Fix `LiveMeetingController::upcoming` authorization check (`SEC-01`) so students only see meetings for their active enrolled batches.
  - Fix `PaymentController::reconciliation` authorization bypass (`SEC-02`) and split `auto_fix` mutation to a dedicated `POST` route with RBAC + audit log.
  - Fix `GuardianConsentController::index` undefined `$this->organization($request)` crash (`SEC-03`).
  - Fix `routes/api.php:257-260` announcement `PATCH`/`DELETE` permissions (`SEC-04`).
  - Add PHPUnit feature tests covering all 4 security fixes.
- **Frontend (`01-Frontend-Web`):**
  - Fix React Rules of Hooks violations in `MarketplacePages.jsx:272-302` and `StudentMarketplaceOperations.jsx:156-167`.
  - Fix broken `api.createTenant(form)` in `SuperAdminApp.jsx:428` and fix status badge clipping (`06-super-admin-dashboard.png`).
  - Fix `MarketplaceAdminOperations.jsx:96` preview URL (`/academies/:slug`) and wire or cleanly handle `line 113` image selection.
  - Replace hardcoded `wa.me/201000000000` (`MarketplacePages.jsx:400`) with real academy contact data.
  - Remove fabricated metrics and fake demo data from production views:
    - `LearningOperations.jsx:225-398` (hardcoded `4-day streak`, `68%`, `480 XP`, fake leaderboard, `files.length || 1`).
    - `TenantAdminApp.jsx:774-777,810,439` (hardcoded `1,284`, `342`, `18`, `84%`, `"2 hours ago"`, `events?.length || 2`).
    - `AttendanceOperations.jsx:795-855` (fake guardian demo grades `95/100`, `19/20`).
    - `AssignmentsQuizzesOperations.jsx:411-603` (remove fake hardcoded "AI Question Generator"; fix True/False casing at `line 358 vs 831`).
  - Replace covert canvas/hardware fingerprinting in `SecureContentProtectionWrapper.jsx:21-60` with an explicit UUID device identifier aligned with `config/device_policy.php` (`SEC-05`).
  - Replace `window.confirm` in `AccountSettings.jsx`, `AssignmentsQuizzesOperations.jsx`, and `StudentBookingPage.jsx` with a shared accessible modal.
  - Fix `03-Mobile-App/.env.example` presence or update `01-Frontend-Web/scripts/validate-integration.mjs:319` so integration validation passes cleanly.

**Exit Criteria:** All 4 backend authorization/crash bugs patched with regression tests; zero Rules of Hooks errors; zero fabricated metrics on Student/Tenant/Guardian dashboards; `validate-marketplace`, `validate-production`, and `validate-integration` all pass.

---

### Phase 2 — Role-Based Navigation Shell, Landing Fixes & Academy Storefront Builder (P1 — Week 2)
**Goal:** Deliver clean academy-first navigation across every role, polish the public landing page, and empower academies/instructors to customize their public storefronts.

- **Public Landing & Shell (`01-Frontend-Web`):**
  - Fix RTL header overlap (`"سوق الكورسات"` vs `"AIN"` logo) and hero frosted overlay in `public/landing/index.html` & `styles.css`.
  - Refactor `AppLayout.jsx` to remove the duplicate sidebar-footer search bar, gate the demo role-switcher behind `VITE_DEMO_MODE`, remove `"ترقية الباقة"` from Super Admin, and implement collapsible grouped sidebars for all 6 roles (Student, Guardian, Solo Instructor, Academy Instructor, Academy Admin, Super Admin).
  - Strictly separate `academy`/`solo_instructor` widgets from `company` corporate tenant widgets in `TenantAdminApp.jsx`, replace raw `<a href>` links with React Router navigation, and wire/clean all unhooked buttons (`lines 603,605,735-736,812,833,967,1247-1272`).
- **Academy Storefront Builder (Backend + Frontend):**
  - Additive PostgreSQL migration adding storefront customization JSONB/columns to `academy_profiles` (theme preset, accent color, hero banner media ID, logo media ID, SEO title/description, social/WhatsApp contact, structured FAQ items, optional custom domain + verification token).
  - Backend endpoints in `AcademyProfileController` for media upload (logo/banner via existing S3/storage pipeline) and storefront settings update.
  - Frontend Storefront Builder UI in `MarketplaceAdminOperations.jsx` with live preview link to `/academies/:slug`.

**Exit Criteria:** Visual verification via Playwright across RTL/LTR and Dark/Light modes at desktop (1440px) and mobile (390px) with zero overlapping controls or clipped badges.

---

### Phase 3 — Structured Student Classroom, Video Progress & Full Curriculum Builder (P1 — Weeks 3–4)
**Goal:** Complete the core LMS teaching and learning loop.

- **Structured Student Classroom (`01-Frontend-Web` + `02-Backend-API`):**
  - Build unified classroom view (`/end-user/courses/:slug/learn`) with collapsible RTL/LTR Module-Lesson tree, completion indicators, Prev/Next navigation, video/PDF/text lesson viewer, and inline lesson quizzes/assignments.
  - Repair and wire `SmartVideoProgressTracker.jsx` to `VideoProgressController` (`POST /api/v1/lessons/{lesson}/video-progress`) with resume-from-last-second and completion threshold sync.
  - Additive migration `lesson_notes` table (`user_id`, `lesson_id`, `content`, `timestamp_seconds`) + CRUD endpoints for personal student lesson notes.
  - Surface real "Continue Learning" resume cards and verifiable completion progress on Student Home.
- **Full Curriculum Builder (`CourseCurriculumOperations.jsx` + `CourseCurriculumController`):**
  - Add module & lesson edit, reorder (`sort_order` batch endpoint), delete/archive, free-preview toggle (`is_free_preview`), and drip release date (`available_at`).
  - Expose `PrivacyController` export & deletion self-service UI in `AccountSettings.jsx` (`SEC-09`).

**Exit Criteria:** An academy admin creates a multi-module course with video/PDF/quiz lessons, a student watches a lesson, refreshes and resumes from the saved timestamp, saves a note, completes the module, and sees accurate real progress.

---

### Phase 4 — Teacher Workspace, Cohort Gradebook, Question Bank & Vouchers/Coupons (P2 — Weeks 5–6)
**Goal:** Give instructors dedicated grading/assessment tools and give academies the commercial promotion tools already advertised on `/sell-courses`.

- **Instructor Workspace & Cohort Gradebook:**
  - Dedicated `/instructor/*` route group scoped to assigned courses/batches.
  - Backend `GradebookController` aggregating student quiz scores, assignment grades, attendance percentage, and video completion percentage per batch (with CSV export).
  - Wire frontend bulk question import to existing `POST /api/v1/organizations/{org}/quizzes/{quiz}/bulk-import` and add a reusable Question Bank (`question_bank_items` additive migration) with topic/difficulty filtering.
- **Vouchers, Coupons & Offline Tuition:**
  - Additive migrations: `vouchers` (code, discount type `%`/fixed, max redemptions, expires_at, course/batch scope, single-use prepaid center codes) and `voucher_redemptions`.
  - Backend `VoucherController` integrated cleanly into `PaymentController::checkout` (preserving Paymob webhook & idempotency logic) plus manual/offline tuition receipt approval workflow for physical centers.
- **Learning Paths / Program Tracks:**
  - Additive migrations: `learning_paths`, `learning_path_courses` (ordered sequence + optional prerequisites) and student track-progress endpoints.

**Exit Criteria:** Teachers grade cohorts from one unified Gradebook; bulk CSV import creates real database quiz questions; academies generate single-use or promo vouchers validated server-side during checkout.

---

### Phase 5 — Dedicated Guardian Portal & Wesam Reference Academy Live Conversion (P2 — Week 7)
**Goal:** Complete family/minor oversight and convert Wesam Grammar Academy from a static client-side demo into a real production reference academy.

- **Dedicated Guardian Portal (`/guardian/*`):**
  - New `GuardianApp.jsx` shell with child switcher, real attendance history, real assessment grades, upcoming live sessions, invoices, and Guardian Consent management (`/guardian/consents` with OTP/email verification flow).
- **Wesam Grammar Academy Live Conversion:**
  - Wire `WesamGrammarAcademyProvisioner` + `WesamGrammarAcademyPublisher` seeders to populate all 20 units, modules, lessons, and 60 server-scored quiz questions into PostgreSQL.
  - Move paid Wesam videos/PDFs out of unauthenticated `public/resources/nahw/` into protected storage behind `ContentController::viewSigned`, leaving Unit 1 explicitly marked `is_free_preview = true` for public exploration.
  - Refactor `WesamNahwJourneyPage.jsx` to fetch curriculum/progress from the Laravel API (retaining an explicitly badged offline/demo preview fallback only when `VITE_DEMO_MODE=true`).

**Exit Criteria:** Guardians log into `/guardian/home` and view verified child progress and manage consents; Wesam Grammar Academy runs end-to-end on Laravel + PostgreSQL with server-side quiz grading and signed media URLs.

---

### Phase 6 — Self-Hosted VPS Production Migration & Hardening (P1/P2 — Week 8)
**Goal:** Replace Railway-specific runtime assumptions with a resilient, reproducible self-hosted VPS deployment architecture.

- **Application & Server Hardening:**
  - Replace `php artisan serve` in `02-Backend-API/Dockerfile` and `entrypoint.sh:129` with **PHP-FPM 8.3+ + Nginx** (production opcache, proper worker pools, graceful reloads).
  - Clean `01-Frontend-Web/server.js:34` CSP to remove `https://*.up.railway.app` and inject exact `API_PUBLIC_ORIGIN`.
  - Enforce `AIO_COOKIE_SECURE=true`, `AIO_REDIS_REQUIRED=true`, and strict `FRONTEND_URL` CORS validation in production.
  - Add `/infra/vps/` production deployment bundle:
    - Nginx reverse proxy vhost configs (TLS via Let's Encrypt/Certbot, HSTS, gzip/brotli, `client_max_body_size`, SPA fallback, `/api` proxy to PHP-FPM, static `/landing` serving).
    - `docker-compose.prod.yml` or systemd/Supervisor unit files for: `php-fpm`, `laravel-queue-worker`, `laravel-scheduler`, `postgresql-17`, `redis-7`, `clamav` daemon, and S3-compatible object storage (Cloudflare R2 / AWS S3 / self-hosted MinIO).
    - Automated encrypted daily `pg_dump` backup script + restore verification runbook + healthcheck & disk/memory alerting.
  - Run full CI verification (`pnpm audit`, `composer audit`, PHPUnit against PostgreSQL, Flutter tests, Playwright E2E).

**Exit Criteria:** Staging VPS passes zero-downtime deploy, HTTPS TLS grade check, queue worker + ClamAV scan test, Paymob sandbox webhook check, backup/restore drill, and Flutter mobile smoke test against staging API.

---

### Phase 7 — Optional Governed AI Module (P3 — Post-VPS Stabilization)
**Goal:** Introduce genuinely useful, privacy-safe educational AI tools behind strict tenant governance (never fake hardcoded responses).

- Backend `AiProviderInterface` abstraction (server-side API keys only, configurable provider).
- Per-tenant `ai_enabled` feature flag, monthly quota enforcement (`ai_usage_logs`), minor-PII redaction middleware, and mandatory teacher draft/review state before publishing AI-drafted quiz questions or lesson summaries.

---

## 3. Backward-Compatible PostgreSQL Migration Plan

All database changes are **strictly additive** (no destructive drops or breaking column renames):

| Migration | Phase | Purpose | Mobile API Impact |
|---|---|---|---|
| `add_storefront_fields_to_academy_profiles` | Phase 2 | Theme preset, logo/banner media IDs, SEO meta, contact, FAQs, custom domain | Backward-compatible optional fields |
| `add_preview_and_drip_to_course_lessons` | Phase 3 | `is_free_preview`, `available_at`, `sort_order` | Backward-compatible defaults (`false`, `null`, `0`) |
| `create_lesson_notes_table` | Phase 3 | Student personal timestamped notes per lesson | New optional endpoint |
| `create_question_bank_items_table` | Phase 4 | Reusable tagged questions per organization | Internal teacher endpoint |
| `create_vouchers_and_redemptions_tables` | Phase 4 | Coupons, center prepaid codes, redemption audit | Optional `voucher_code` checkout field |
| `create_learning_paths_tables` | Phase 4 | Multi-course tracks & ordering | New optional endpoint |
| `create_ai_usage_logs_table` | Phase 7 | Tenant AI quota & audit trail | Backend-only |

---

## 4. Exact Files Expected to Change (Across Phases 1–6)

### Backend (`02-Backend-API`)
- `routes/api.php` (RBAC fixes, guardian/instructor/gradebook/voucher/notes/learning-path routes)
- `app/Http/Controllers/Api/V1/LiveMeetingController.php` (SEC-01 fix)
- `app/Http/Controllers/Api/V1/PaymentController.php` (SEC-02 fix + voucher validation)
- `app/Http/Controllers/Api/V1/GuardianConsentController.php` (SEC-03 fix + consent verification)
- `app/Http/Controllers/Api/V1/AcademyProfileController.php` (Storefront Builder fields & media upload)
- `app/Http/Controllers/Api/V1/CourseCurriculumController.php` (Edit/reorder/delete/preview/drip)
- `app/Http/Controllers/Api/V1/ContentController.php` (Shorter signed TTL + anomaly logging)
- New controllers: `GradebookController.php`, `VoucherController.php`, `LessonNoteController.php`, `QuestionBankController.php`, `LearningPathController.php`
- `config/cors.php`, `config/aio.php` (Production-safe defaults)
- `database/migrations/*` (Additive migrations listed in Section 3)
- `database/seeders/*` (Wire `WesamGrammarAcademyProvisioner` into reference seeder)
- `tests/Feature/*` (Regression tests for SEC-01..04 + new endpoints)
- `Dockerfile`, `entrypoint.sh` (Replace `php artisan serve` with PHP-FPM + Nginx)

### Frontend (`01-Frontend-Web`)
- `public/landing/index.html`, `public/landing/styles.css` (RTL navbar collision + hero frosted overlay fixes)
- `server.js` (Remove `*.up.railway.app` CSP wildcard, support `API_PUBLIC_ORIGIN`)
- `src/components/AppLayout.jsx` (Grouped role sidebars, remove duplicate search, gate demo switcher, remove Super Admin upgrade CTA)
- `src/components/SecureContentProtectionWrapper.jsx` (Replace hardware fingerprinting with explicit UUID device ID)
- `src/components/SmartVideoProgressTracker.jsx` (Fix `apiService` import, track `currentSecondsRef`, wire to `VideoProgressController`)
- `src/components/ConfirmModal.jsx` (New shared accessible RTL/LTR confirmation dialog replacing `window.confirm`)
- `src/pages/MarketplacePages.jsx` (Fix Hooks violation, remove fake WhatsApp, add real syllabus preview)
- `src/pages/StudentMarketplaceOperations.jsx` (Fix Hooks violation, build Structured Student Classroom)
- `src/pages/LearningOperations.jsx` (Remove hardcoded streak/XP/leaderboard/certificates; wire real progress)
- `src/pages/TenantAdminApp.jsx` (Remove hardcoded KPIs, separate corporate vs academy widgets, fix `<a href>` & unhooked buttons)
- `src/pages/SuperAdminApp.jsx` (Fix `createTenant`, fix status badge clipping)
- `src/pages/MarketplaceAdminOperations.jsx` (Fix preview link, wire uploads, Storefront Builder UI)
- `src/pages/CourseCurriculumOperations.jsx` (Full module/lesson edit/reorder/drip/preview)
- `src/pages/AssignmentsQuizzesOperations.jsx` (Remove fake AI generator, fix True/False casing, wire bulk import & Question Bank)
- `src/pages/AttendanceOperations.jsx` (Remove fabricated guardian demo grades)
- `src/pages/AccountSettings.jsx` (Expose `PrivacyController` export/deletion UI, replace `window.confirm`)
- `src/pages/WesamNahwJourneyPage.jsx` (Convert to live API-driven Reference Academy with free Unit 1 preview)
- New pages: `src/pages/GuardianApp.jsx`, `src/pages/InstructorWorkspace.jsx`, `src/pages/GradebookPage.jsx`, `src/pages/VouchersPage.jsx`
- `src/services/api.js` (Add methods for new endpoints + `createTenant`)
- `scripts/validate-integration.mjs` (or add `03-Mobile-App/.env.example`)

### Mobile & Infrastructure
- `03-Mobile-App/.env.example` (Add missing template referenced by `validate-integration.mjs:319`; zero breaking API changes to Flutter app)
- `infra/vps/*` (New Nginx, PHP-FPM, Supervisor/systemd, Docker Compose, and backup/restore templates)

---

## 5. Git Workflow & Quality Verification Matrix

- **Branching Policy:** Never push directly to `main`. Create feature branch `feature/academy-first-evolution` (and phase sub-PRs) in the real Git repository (note: `.git` is not present inside this sandbox workspace).
- **Verification Required Before Production Deployment:**
  1. **Frontend:** `npm --prefix 01-Frontend-Web run build`, `validate-marketplace.mjs`, `validate-production.mjs`, `validate-integration.mjs`, Playwright E2E across RTL/LTR + Dark/Light + 390px/1440px viewports.
  2. **Backend (on CI / PHP-enabled runner):** `composer audit`, `php artisan test` against PostgreSQL 17 (all 42 existing tests + new Phase 1–5 tests), `php artisan migrate --fresh --seed` idempotency check.
  3. **Mobile (on CI / Flutter-enabled runner):** `flutter analyze`, `flutter test`, API contract smoke test against staging backend.
  4. **VPS Staging Drill:** TLS check, Redis + queue worker check, ClamAV EICAR quarantine test, Paymob sandbox webhook replay check, `pg_dump` backup + restore drill.
