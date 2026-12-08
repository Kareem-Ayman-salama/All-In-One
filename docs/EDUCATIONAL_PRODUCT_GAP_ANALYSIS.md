# Educational Product Gap Analysis — AIN Platform

**Audit Date:** 2026-12-06  
**Baseline Commit:** `8f5cf523033dfe290bb18755f93173a8b498c310` (`main`)  
**Scope:** Gap analysis between the current AIN platform implementation and the academy-first educational ecosystem vision (LMS + Academy Management + Educational Marketplace + Student/Parent/Instructor/Admin workflows), plus proposed role-based navigation and page-level enhancements preserving the approved `#16458F` visual identity, Arabic RTL / English LTR localization, and Dark/Light themes.

---

## 1. Executive Summary

AIN already possesses a solid multi-tenant foundation in Laravel 13 + PostgreSQL + Sanctum (`02-Backend-API`), a rich React 19 SPA (`01-Frontend-Web`) with Arabic RTL / English LTR and Dark/Light mode support, and a companion Flutter client (`03-Mobile-App`). However, auditing the live UI and source code reveals a structural split:

1. **Legacy corporate-workspace vocabulary collides with academy-first education.** Generic tenant routes and workspaces still display corporate concepts (`TechCorp Egypt`, HR/Sales/IT rooms, `"دليل إطلاق الأكاديمية"` on corporate tenants) alongside academy features (`01-Frontend-Web/src/pages/TenantAdminApp.jsx`, verified in `05-tenant-admin-dashboard.png`).
2. **Backend capabilities outpace frontend wiring.** The Laravel backend already implements `CourseCurriculumController` (modules & lessons), `VideoProgressController` (watched seconds & completion %), `PrivacyController` (GDPR/PDPL export & deletion), `GuardianConsentController`, `QuizController::bulkImport`, and `WesamGrammarAcademyProvisioner`, yet the React UI either leaves them unwired, partially wired, or replaced with static mock fallbacks.
3. **Several user-facing views blend real API states with hardcoded/demo data** (student dashboard streak/XP/leaderboard in `LearningOperations.jsx:225-398`, tenant member KPIs in `TenantAdminApp.jsx:774-777`, guardian demo grades in `AttendanceOperations.jsx:795-855`, hardcoded "AI Question Generator" in `AssignmentsQuizzesOperations.jsx:411-603`, static Wesam journey in `WesamNahwJourneyPage.jsx`).
4. **Core academy-growth workflows are missing:** Academy Storefront Builder (theme/banner/SEO/custom domain), Vouchers/Coupons & Promotions (advertised on `/sell-courses` but absent), unified Instructor Gradebook, structured Student Classroom with lesson-tree + resume playback, dedicated Guardian Portal shell, and Learning Paths / Program Tracks.

---

## 2. Domain-by-Domain Gap Analysis

### 2.1 Public Website, Discovery & Academy Conversion

| Capability | Current Status | Code / Visual Evidence | Educational Gap |
|---|---|---|---|
| Public Landing Page (`/landing/index.html`) | **Verified working** (with layout defects) | `01-Frontend-Web/public/landing/index.html`, `script.js`, `01-landing-desktop.png` | Header RTL pill `"سوق الكورسات"` overlaps `"AIN"` brand logo (`01-landing-desktop.png`); hero white frosted card obscures the preview visual behind it. Two separate frontends (static HTML landing vs React SPA) cause duplicated navigation & copy drift. |
| Marketplace Discovery (`/courses`, `/academies`, `/academies/:slug`, `/courses/:slug`) | **Partially implemented** | `01-Frontend-Web/src/pages/MarketplacePages.jsx:272-302,400`, `02-marketplace-courses.png` | Rules of Hooks violation in `MarketplacePages.jsx:272-302` risks runtime crashes; fake WhatsApp link `wa.me/201000000000` (`line 400`); no verified review/rating model backed by enrollments; no category/level/language/price range faceted filtering backed by real DB queries. |
| Academy Launch / Sell Courses Funnel (`/sell-courses`) | **Partially implemented** | `01-Frontend-Web/src/pages/MarketplacePages.jsx` | Advertises vouchers/coupons, automated payouts, and branded academy storefronts, none of which are end-to-end implemented yet. |

### 2.2 Academy Storefront & Brand Identity Builder

| Capability | Current Status | Code Evidence | Educational Gap |
|---|---|---|---|
| Basic Academy Profile (Name, Slug, Bio, Publish toggle) | **Implemented but not verified** | `02-Backend-API/app/Http/Controllers/Api/V1/AcademyProfileController.php`, `01-Frontend-Web/src/pages/MarketplaceAdminOperations.jsx:96,113` | Preview button in `MarketplaceAdminOperations.jsx:96` links to broken `/marketplace?academy=...` instead of `/academies/:slug`; logo/cover "Choose Image" button (`line 113`) is unhooked. |
| Storefront Theme Presets, Banner/Logo Upload, SEO Meta, FAQ & Verified Testimonials | **Missing** | — | Academies and independent instructors cannot visually customize their storefront hero, color accent, cover imagery, SEO metadata, or structured FAQ/social-proof blocks backed by real database records. |
| Custom Domain / Subdomain Mapping | **Missing** | — | No tenant domain verification (`CNAME`/TXT) or host-header resolution for white-label academy storefronts. |

### 2.3 Student Portal & Structured Classroom

| Capability | Current Status | Code / Visual Evidence | Educational Gap |
|---|---|---|---|
| Student Portal Home (`/end-user/home`) | **Partially implemented** | `01-Frontend-Web/src/pages/LearningOperations.jsx:225-398`, `04-student-portal.png` | Hardcodes `4-day streak`, `68%`, `480 XP`, fake leaderboard, and uses `files.length || 1` as certificate count. Must render strictly real enrollment, completion, upcoming sessions, and due-assignment metrics (with clean empty states when zero). |
| Structured Course Classroom (Module/Lesson Tree + Prev/Next + Lesson Notes) | **Partially implemented** | `01-Frontend-Web/src/pages/StudentMarketplaceOperations.jsx:156-167`, `02-Backend-API/app/Http/Controllers/Api/V1/CourseCurriculumController.php` | Rules of Hooks violation (`StudentMarketplaceOperations.jsx:156-167`). No unified classroom player combining left/right RTL collapsible module-lesson sidebar, embedded video/PDF/text viewer, prev/next lesson navigation, per-lesson personal notes, and inline lesson quiz/assignment completion gates. |
| Video Progress Resume & Completion Tracking | **Implemented but not verified** (Backend) / **Broken** (Frontend) | `02-Backend-API/app/Http/Controllers/Api/V1/VideoProgressController.php`, `01-Frontend-Web/src/components/SmartVideoProgressTracker.jsx` | Backend `VideoProgressController` exists, but `SmartVideoProgressTracker.jsx` is dead code with a broken `apiService` import and never updates `currentSecondsRef`. |
| Certificates & Transcripts | **Partially implemented** | `02-Backend-API/routes/api.php` (certificates routes), `LearningOperations.jsx:306` | Needs verifiable completion eligibility rules (% lessons completed + required quiz pass threshold) and real downloadable certificate records with verification codes. |
| Learning Paths / Multi-Course Program Tracks | **Missing** | — | No sequenced track model grouping multiple courses with prerequisites, track-level progress, and program completion badges/certificates. |

### 2.4 Curriculum Builder, Assessments & Teacher Workspace

| Capability | Current Status | Code Evidence | Educational Gap |
|---|---|---|---|
| Course, Batch & Module/Lesson Management | **Partially implemented** | `01-Frontend-Web/src/pages/CourseCurriculumOperations.jsx`, `02-Backend-API/app/Http/Controllers/Api/V1/CourseCurriculumController.php` | Frontend allows basic listing/creation but lacks full module/lesson edit, drag-or-button reorder, archive/delete, lesson visibility (preview vs enrolled-only), and drip scheduling. |
| Quizzes, Assignments & Question Bank | **Partially implemented** | `01-Frontend-Web/src/pages/AssignmentsQuizzesOperations.jsx:358,411-603,831`, `02-Backend-API/app/Http/Controllers/Api/V1/QuizController.php` | True/False casing bug (`"True"` vs `"true"`); bulk CSV/JSON import UI does not invoke backend `POST .../quizzes/{quiz}/bulk-import`; reusable Question Bank UI with tags/difficulty filters is missing; fake hardcoded "AI Question Generator" (`lines 411-603`) misleads teachers. |
| Unified Instructor Gradebook & Cohort Analytics | **Missing** | — | Teachers must jump across separate Assignment, Quiz, and Attendance screens to understand a single student's standing. Need a cohort Gradebook matrix (Student × Quizzes × Assignments × Attendance × Video Completion %) with CSV export and at-risk student flags. |
| Independent Instructor ("Solo Mode") Experience | **Partially implemented** | `01-Frontend-Web/src/pages/TenantAdminApp.jsx:325,339`, `01-Frontend-Web/src/domain/organization.js` | `solo_instructor` mode still leaks Wesam-specific hardcoded Arabic copy and corporate room terminology instead of a streamlined solo-educator workspace. |

### 2.5 Academy Operations, Commerce & Promotions

| Capability | Current Status | Code / Visual Evidence | Educational Gap |
|---|---|---|---|
| Enrollment, Batches, Attendance & Live Meetings | **Implemented but not verified** (Backend) / **Partially implemented** (Frontend) | `01-Frontend-Web/src/pages/AttendanceOperations.jsx`, `02-Backend-API/app/Http/Controllers/Api/V1/LiveMeetingController.php` | `TenantAdminApp.jsx` shows corporate & academy widgets mixed together (`05-tenant-admin-dashboard.png`), uses hardcoded member KPIs (`1,284`, `342`, `18`, `84%`), `"2 hours ago"`, and unhooked action buttons (`lines 603,605,735-736,812,833,967,1247-1272`). |
| Payments & Paymob Integration | **Blocked by external integration** | `02-Backend-API/app/Http/Controllers/Api/V1/PaymentController.php` | Paymob checkout/webhook requires live credentials & merchant config; reconciliation endpoint has an authorization bug (see `SECURITY_AND_PRIVACY_REVIEW.md`). |
| Vouchers, Coupons & Promotional Discounts | **Missing** | — | Explicitly promised on `/sell-courses`, required by Egyptian/MENA academies for center prepaid scratch cards, seasonal discounts, and installment/scholarship waivers. |
| Manual / Offline Tuition Recording (Cash / Bank Transfer / Vodafone Cash) | **Partially implemented** | `02-Backend-API/routes/api.php` (enrollments/payments) | Physical centers need first-class receipt logging and pending-approval payment verification alongside online Paymob checkout. |

### 2.6 Parent / Guardian Portal & Minor Oversight

| Capability | Current Status | Code Evidence | Educational Gap |
|---|---|---|---|
| Guardian Account, Linking & Minor Consent | **Implemented but not verified** (Backend bug) / **Partially implemented** (Frontend) | `02-Backend-API/app/Http/Controllers/Api/V1/GuardianConsentController.php:29-31`, `01-Frontend-Web/src/pages/AttendanceOperations.jsx:795-855` | Backend crashes on admin listing (`$this->organization($request)` undefined). Frontend embeds guardian views inside generic student/attendance screens and fabricates demo grades (`95/100`, `19/20`) when data is empty. No dedicated `/guardian/*` portal shell or OTP/email guardian consent verification UI. |

### 2.7 Wesam Grammar Academy (Reference Academy Conversion)

| Capability | Current Status | Code / Visual Evidence | Educational Gap |
|---|---|---|---|
| Wesam Nahw 20-Unit Interactive Journey | **Demo or prototype** | `01-Frontend-Web/src/pages/WesamNahwJourneyPage.jsx`, `wesamNahwJourneyData.js`, `03-wesam-nahw-journey.png`, `02-Backend-API/app/Services/WesamGrammarAcademyProvisioner.php` | Currently loads 20 units and 60 quiz answer keys from a static frontend JS bundle, saves progress only in `localStorage`, and serves 4 MP4 videos + 2 PDFs openly from `public/resources/nahw/`. Meanwhile, the backend already has `WesamGrammarAcademyProvisioner` and `WesamGrammarAcademyPublisher`. Converting Wesam into a **real backend-seeded Reference Academy** (with clearly labeled public demo preview lessons + authenticated server-scored quizzes + signed protected assets) will prove the entire LMS pipeline end-to-end. |

### 2.8 Future-Ready Optional AI Module Architecture

| Capability | Current Status | Code Evidence | Educational Gap |
|---|---|---|---|
| AI Question / Study Tools | **Demo or prototype** (Fake hardcoded output) | `01-Frontend-Web/src/pages/AssignmentsQuizzesOperations.jsx:411-603` | Must remove the misleading fake hardcoded generator immediately. Replace in a later phase with a strictly **optional, backend-mediated AI module** featuring: (1) provider abstraction (`AiProviderInterface` behind Laravel services, never exposing keys to browser), (2) per-tenant opt-in feature flag & monthly token/request quota, (3) strict human-in-the-loop teacher review queue before publishing generated questions or lesson summaries, (4) PII redaction for minor data, and (5) full audit logging of prompts/usage. |

---

## 3. Proposed Sidebar Structures for Every Role

All roles share three non-negotiable shell improvements (fixing defects confirmed in `04-student-portal.png`, `05-tenant-admin-dashboard.png`, and `06-super-admin-dashboard.png`):
- **Single global search bar** in the top header only (remove the duplicate sidebar-footer search bar).
- **Clear Environment / Demo Banner** only when running in demo/sandbox mode (hide demo role-switcher completely in production builds).
- **Grouped collapsible sections** with max 5–7 primary items visible without clipping `الإعدادات` (`Settings`), and role-appropriate CTAs (never show `"ترقية الباقة"` to Super Admin).

### 3.1 Student (`end_user` / `student`)
1. **Learning (`التعلم`)**
   - Home / Overview (`/end-user/home`) — Real enrolled courses, resume last lesson, upcoming live sessions, due items
   - My Courses (`/end-user/courses`) — Launches Structured Classroom (`/end-user/courses/:slug/learn`)
   - Learning Paths (`/end-user/paths`) — Multi-course tracks & milestones
   - Schedule & Live Classes (`/end-user/schedule`) — Upcoming live meetings & session calendar
2. **Assessments & Progress (`التقييمات والتقدم`)**
   - Assignments & Quizzes (`/end-user/assessments`) — Due, submitted, and graded work
   - Attendance & Grades (`/end-user/progress`) — Real attendance log & gradebook summary
   - Certificates (`/end-user/certificates`) — Earned certificates & verification links
3. **Discover & Account (`الاستكشاف والحساب`)**
   - Browse Marketplace (`/courses`)
   - Announcements & Notifications (`/end-user/announcements`)
   - Account, Devices & Privacy (`/end-user/settings`) — Includes Privacy Export & Deletion UI

### 3.2 Parent / Guardian (`guardian`) — New Dedicated Shell (`/guardian/*`)
1. **Family Overview (`متابعة الأبناء`)**
   - Guardian Dashboard (`/guardian/home`) — Linked students selector, real attendance & assessment alerts
   - Attendance Log (`/guardian/attendance`) — Per-child session presence/absence history
   - Academic Progress & Grades (`/guardian/progress`) — Real quiz/assignment scores & course completion
   - Upcoming Schedule (`/guardian/schedule`) — Live classes & exam dates
2. **Consent, Billing & Account (`الموافقات والحساب`)**
   - Consents & Permissions (`/guardian/consents`) — Minor consent approvals, revocations, device limits
   - Invoices & Payments (`/guardian/payments`) — Receipts and tuition history
   - Account & Privacy (`/guardian/settings`)

### 3.3 Independent Instructor / Solo Educator (`solo_instructor` mode)
1. **Teaching (`التدريس`)**
   - Educator Home (`/tenant-admin/dashboard`) — Real enrolled students, active courses, revenue summary
   - My Courses & Curriculum (`/tenant-admin/courses`) — Modules, lessons, drip & preview toggles
   - Live Sessions & Attendance (`/tenant-admin/sessions`)
   - Assignments, Quizzes & Gradebook (`/tenant-admin/assessments`)
2. **Storefront & Growth (`المتجر والنمو`)**
   - Public Profile & Storefront (`/tenant-admin/storefront`) — Bio, branding, preview link `/academies/:slug`
   - Students & Enrollments (`/tenant-admin/students`)
   - Payments & Vouchers (`/tenant-admin/finance`)
3. **Settings (`الإعدادات`)**
   - Account, Security & Plan (`/tenant-admin/settings`)

### 3.4 Academy Instructor (`instructor` inside a multi-teacher academy)
1. **My Teaching (`مساحة المعلم`)**
   - Instructor Dashboard (`/instructor/home`) — Assigned batches, ungraded submissions, next live class
   - Assigned Courses & Curriculum (`/instructor/courses`) — Scoped to assigned courses/batches
   - Batches & Roster (`/instructor/batches`)
   - Live Classes & Attendance (`/instructor/attendance`)
   - Quizzes, Assignments & Question Bank (`/instructor/assessments`)
   - Cohort Gradebook (`/instructor/gradebook`) — Unified student performance matrix
2. **Communication & Account (`التواصل والحساب`)**
   - Batch Announcements (`/instructor/announcements`)
   - Account & Settings (`/instructor/settings`)

### 3.5 Academy Admin / Owner (`organization_owner`, `organization_admin` in `academy` mode)
1. **Overview (`نظرة عامة`)**
   - Academy Dashboard (`/tenant-admin/dashboard`) — Real enrollments, active learners, completion, revenue
2. **Academic Operations (`الإدارة التعليمية`)**
   - Courses & Curriculum Builder (`/tenant-admin/courses`)
   - Learning Paths (`/tenant-admin/paths`)
   - Batches & Schedules (`/tenant-admin/batches`)
   - Assessments, Question Bank & Gradebook (`/tenant-admin/assessments`)
   - Attendance & Live Meetings (`/tenant-admin/attendance`)
   - Content Library & Protected Media (`/tenant-admin/content`)
3. **People (`المستخدمون`)**
   - Students & Enrollments (`/tenant-admin/students`)
   - Instructors & Staff Roles (`/tenant-admin/team`)
   - Guardians & Minor Consents (`/tenant-admin/guardians`)
4. **Storefront & Finance (`المتجر والمالية`)**
   - Academy Storefront Builder (`/tenant-admin/storefront`)
   - Payments, Invoices & Offline Receipts (`/tenant-admin/payments`)
   - Vouchers & Coupons (`/tenant-admin/vouchers`)
5. **Governance (`الإعدادات والأمان`)**
   - Announcements (`/tenant-admin/announcements`)
   - Audit Logs & Device Security (`/tenant-admin/security`)
   - Academy Settings & Plan (`/tenant-admin/settings`)

*(Note: Corporate tenants in `organization_type = company` mode keep their existing secure rooms/document workflows cleanly separated from academy widgets so HR/Sales rooms never display `"دليل إطلاق الأكاديمية"`.)*

### 3.6 Platform Super Admin (`super_admin`)
1. **Platform Overview (`لوحة المنصة`)**
   - Executive Overview (`/super-admin/dashboard`) — Real tenant counts, active seats, platform health (no `"ترقية الباقة"` CTA)
2. **Tenants & Marketplace (`الأكاديميات والسوق`)**
   - Academies & Organizations (`/super-admin/tenants`) — Fix broken `createTenant` call + fix status badge clipping
   - Marketplace Moderation & Featured Listings (`/super-admin/marketplace`)
   - Plans, Subscriptions & Quotas (`/super-admin/plans`)
   - Platform Revenue & Paymob Reconciliation (`/super-admin/reconciliation`)
3. **Trust, Safety & Operations (`الأمان والتشغيل`)**
   - Security Events & Malware Quarantine (`/super-admin/security`)
   - Compliance, Privacy Requests & Consents (`/super-admin/compliance`)
   - Audit Logs (`/super-admin/audit`)
   - Platform Settings & Feature Flags (`/super-admin/settings`)

---

## 4. Recommended Page-Level Changes (Preserving Existing Visual Identity)

All page refinements preserve AIN's approved `#16458F` deep blue primary palette, Cairo/Inter Arabic+English typography, RTL/LTR symmetry, and Dark/Light token system.

1. **Public Landing Page (`/landing/index.html` & `script.js`)**
   - Fix RTL navbar spacing so `"سوق الكورسات"` never collides with the `"AIN"` logo (`01-landing-desktop.png`).
   - Adjust hero preview card opacity/placement so the academy preview visual is clearly legible without being obscured by the white frosted overlay.
   - Keep honest content-protection wording already verified in `script.js:179-187,265,367`.
2. **Marketplace & Course Detail (`/courses`, `/academies/:slug`, `/courses/:slug`)**
   - Fix Rules of Hooks violation (`MarketplacePages.jsx:272-302`).
   - Replace hardcoded `wa.me/201000000000` (`line 400`) with each academy's real configured support contact (or hide CTA if unconfigured).
   - Add real syllabus preview (expandable module/lesson list showing free preview lessons vs enrolled-only lessons) and verified enrollment-based course metadata without fabricated counters.
3. **Structured Student Classroom (`/end-user/courses/:slug/learn`)**
   - Introduce a focused classroom layout: collapsible RTL/LTR Module-Lesson sidebar with completion checkmarks, main viewport supporting video (wired to `VideoProgressController` with resume & 10-second heartbeat), protected PDF/slides, rich text notes, and inline lesson quiz/assignment drawer.
   - Fix `SmartVideoProgressTracker.jsx` (correct API client import, track `currentSecondsRef`, flush progress on pause/unmount/interval).
4. **Student Portal Home (`/end-user/home`)**
   - Remove hardcoded streak (`4-day`), `68%`, `480 XP`, fake leaderboard, and `files.length || 1` certificate count (`LearningOperations.jsx:225-398`).
   - Render real "Continue Learning" card from `VideoProgressController`, real upcoming live sessions, real due assessments, and honest empty states when a student is newly enrolled.
5. **App Shell & Navigation (`AppLayout.jsx`)**
   - Remove duplicate sidebar-footer search bar across all roles.
   - Gate the demo role-switcher strictly behind an explicit `VITE_DEMO_MODE === 'true'` flag with a clear `"بيئة عرض تجريبي / Demo Mode"` banner.
   - Group Super Admin and Tenant Admin sidebars into collapsible sections so `الإعدادات` never clips at `1440×900` (`06-super-admin-dashboard.png`).
   - Remove the green `"ترقية الباقة"` button from Super Admin (`06-super-admin-dashboard.png`).
6. **Tenant Admin Dashboard & Curriculum (`TenantAdminApp.jsx`, `CourseCurriculumOperations.jsx`, `AssignmentsQuizzesOperations.jsx`)**
   - Replace hardcoded member KPIs (`1,284`, `342`, `18`, `84%`), `"2 hours ago"`, and `events?.length || 2` with real API metrics or truthful empty/zero states.
   - Strictly separate `academy` / `solo_instructor` dashboard cards from `company` corporate tenant cards (`05-tenant-admin-dashboard.png`).
   - Replace raw `<a href>` navigation with React Router `<Link>`/`navigate`, wire or remove all unhooked buttons (`TenantAdminApp.jsx:603,605,735-736,812,833,967,1247-1272`), and replace `window.confirm` with accessible confirmation modals.
   - Fix True/False answer casing (`"true"`/`"false"`), wire bulk import to `POST .../quizzes/{quiz}/bulk-import`, and remove the fake hardcoded "AI Question Generator".
7. **Marketplace Admin & Storefront Builder (`MarketplaceAdminOperations.jsx`)**
   - Fix preview link (`line 96`) to point to `/academies/:slug`, wire logo/cover upload (`line 113`), and add theme/SEO/FAQ configuration tabs.
8. **Account Settings & Privacy (`AccountSettings.jsx`)**
   - Expose real Privacy Data Export (`GET /api/v1/privacy/export`) and Account Deletion Request/Cancel (`POST`/`DELETE /api/v1/privacy/deletion-request`) UI backed by `PrivacyController`.
9. **Guardian Portal & Attendance (`AttendanceOperations.jsx` + new `/guardian/*` routes)**
   - Remove fabricated demo grades (`95/100`, `19/20` at `lines 795-855`).
   - Build a dedicated `/guardian/*` portal shell with child switcher, consent approval/revocation panel, real attendance, real assessment grades, and receipts.
10. **Super Admin Dashboard (`SuperAdminApp.jsx`)**
    - Fix `api.createTenant(form)` bug (`line 428`) by wiring to the real provisioning endpoint.
    - Fix horizontal clipping on `"نشط"` / `"قريب الانتهاء"` status pills in the Recent Tenants table (`06-super-admin-dashboard.png`).
11. **Wesam Grammar Academy (`/courses/nahw-from-foundations-to-mastery/journey`)**
    - Convert from static `wesamNahwJourneyData.js` + `localStorage` into a real seeded academy powered by `WesamGrammarAcademyProvisioner` + `CourseCurriculumController` + `QuizController` (server-side scoring) + signed media streaming, while keeping Unit 1 freely previewable as an explicit public demo sample.
