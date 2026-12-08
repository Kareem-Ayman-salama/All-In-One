# AIN Platform — Current Platform Audit (Phase 0)

- **Repository**: `https://github.com/Kareem-Ayman-salama/All-In-One`
- **Baseline Branch**: `main`
- **Reviewed Baseline Commit**: `8f5cf523033dfe290bb18755f93173a8b498c310`
- **Audit Scope**: Phase 0 read-only inspection (no application redesign or architectural refactor performed)
- **Target Evolution**: Academy-first educational ecosystem + Railway-to-VPS migration readiness

---

## 1. Executive Summary

AIN Platform is a **multi-tier educational SaaS monorepo** with substantial production-oriented architecture already in place across a React 19 SPA (`01-Frontend-Web`), a Laravel 13 + Sanctum + PostgreSQL API (`02-Backend-API`, 509 lines of versioned `/api/v1` routes, 34 migrations, 42 PHPUnit feature tests), and a Flutter mobile app (`03-Mobile-App`).

The platform already preserves a strong bilingual (Arabic RTL / English LTR) visual identity anchored around royal blue (`#16458F`), clean rounded surfaces, dark/light themes, and extensive backend workflows (multi-tenant isolation, RBAC, Paymob payment intents + webhooks + reconciliation, ClamAV malware scanning, QR attendance, certificates, guardian consent registry, curriculum modules/lessons, and Wesam Grammar Academy backend provisioning).

However, Phase 0 inspection uncovered **critical gaps between backend maturity and frontend integration**, **hardcoded/fabricated demo metrics inside production components**, **broken or dead interactions**, **concrete authorization defects**, and **Railway-coupled deployment artifacts** that must be systematically resolved before scaling on a self-hosted VPS.

---

## 2. Current Monorepo Architecture

| Layer | Directory | Tech Stack | Current Serving / Runtime Model |
|---|---|---|---|
| **Web Frontend (SPA)** | `01-Frontend-Web` | React 19.1, Vite 6.4, React Router 7, Lucide icons, `qrcode.react`, `recharts` | Custom CSS design system (`src/styles.css`, ~83 KB); served in prod via `01-Frontend-Web/server.js` (Node HTTP static server on port `3000`). |
| **Public Landing Page** | `01-Frontend-Web/public/landing` | Standalone vanilla HTML/CSS/JS (`index.html`, `style.css`, `script.js` 1,902 lines) | Root `/` redirects via `window.location.replace("/landing/index.html")` in SPA (`src/App.jsx:109-112`) or directly served by `server.js:75` in production. |
| **Backend API** | `02-Backend-API` | PHP `^8.3`, Laravel `^13.8`, Sanctum `^4.0`, Predis `^3.0`, Scramble OpenAPI | Versioned REST API under `/api/v1/*` (`routes/api.php`), PostgreSQL primary DB (34 migrations), Redis/database queue & cache. Docker image currently boots `php artisan serve` (`entrypoint.sh:129`). |
| **Mobile App** | `03-Mobile-App` | Flutter (`sdk >=3.6.0`), Riverpod, Dio, GoRouter, Freezed, `flutter_secure_storage`, Firebase Messaging/Crashlytics | Android-first release config (`pubspec.yaml:46-63`); consumes `/api/v1/*` documented in `01-Frontend-Web/docs/mobile-openapi.json` & `03-Mobile-App/WEB_MOBILE_FEATURE_MAPPING.md`. |
| **CI/CD & Releases** | `.github/workflows`, `04-Docs-And-Specs`, `05-Releases` | GitHub Actions (`ci.yml`, `mobile-ci.yml`, `mobile-release.yml`) | Frontend (`pnpm` + Playwright), Backend (PHP 8.3 + Postgres 17 + PHPUnit + Pint + Composer audit), Mobile build workflows. |

---

## 3. Frontend Architecture, Routing & Design System Audit

### 3.1 Routing & Shell Structure (`01-Frontend-Web/src/App.jsx`)
- **Public & Marketplace Routes**: `/` (redirects to `/landing/index.html`), `/courses`, `/courses/:courseSlug`, `/courses/:courseSlug/journey` (`WesamNahwJourneyPage`), `/academies`, `/academies/:academySlug`, `/sell-courses`, `/booking/:courseId`, `/booking/success`, `/checkout`, `/certificates/verify/:code`, `/attendance/check-in`.
- **Auth & Legal Routes**: `/login`, `/create-account`, `/register-company`, `/forgot-password`, `/reset-password`, `/invite/:token`, `/workspaces`, `/privacy`, `/terms`, `/support`.
- **Role Shells (`AppLayout.jsx`)**:
  - `/end-user/:page` → `EndUserApp.jsx` (Student / Guardian / Employee unified portal)
  - `/tenant-admin/:page` → `TenantAdminApp.jsx` (Academy Owner / Admin / Instructor / Staff — with `workspace_mode` toggle between `full_academy` and `solo_instructor`)
  - `/super-admin/:page` → `SuperAdminApp.jsx` (Platform Super Admin)
- **Localization & Theme**:
  - `LanguageContext.jsx` manages Arabic (`ar`, `dir="rtl"`, default) and English (`en`, `dir="ltr"`), synced via `localStorage` keys `ain-language` and `ain-landing-lang` (`LanguageContext.jsx:464-471`).
  - `ThemeContext.jsx` toggles `light` / `dark` via `localStorage` (`ain-theme`, `ThemeContext.jsx:6-10`).
  - `AccountSettings.jsx:107-111` allows runtime `--primary` / `--ain-accent` customization.

### 3.2 Landing Page Serving Mechanism
- **Dual-Frontend Split**: The landing page (`/public/landing/index.html` + `script.js` + `style.css`) is completely decoupled from the React SPA. Navigation from `/` into `/courses` or `/login` triggers a full browser document load, and returning to `/` triggers `window.location.replace("/landing/index.html")` (`src/App.jsx:110`).
- **Observed Visual Defects on `/landing/index.html`** (verified via Playwright screenshot `.aistudio/artifacts/computer_use/01-landing-desktop.png` at `1440x900` RTL):
  1. Top navigation pill `"سوق الكورسات"` collides with and overlaps the `"AIN"` brand text on the right.
  2. The left-side interactive hero browser preview card renders as an oversized opaque/frosted white rectangle that obscures the classroom preview behind it (`حضور الحصة اليوم` is clipped behind the `+120 XP` badge card).

### 3.3 Observed Visual & UX Defects in Authenticated Portals
Verified via Playwright browser capture (`.aistudio/artifacts/computer_use/04-student-portal.png`, `05-tenant-admin-dashboard.png`, `06-super-admin-dashboard.png` at `1440x900`):
1. **Duplicate Search Bars**: Every authenticated shell (`AppLayout.jsx`) renders **two** global search inputs simultaneously — one in the top header (`Ctrl K`) and a second one pinned in the sidebar footer.
2. **Super Admin Sidebar Overflow & Wrong CTA** (`06-super-admin-dashboard.png`): 15+ flat navigation items overflow behind the sticky bottom panel (`الإعدادات` is half-clipped), and the Super Admin sees a green `"ترقية الباقة"` ("Upgrade Plan") CTA that belongs only to tenant admins.
3. **Super Admin Recent Tenants Badge Collision** (`06-super-admin-dashboard.png`): Status labels (`نشط`, `قريب الانتهاء`) collide with the tenant rows and clip vertically.
4. **Demo Role-Switcher Exposed in Top Bar**: In mock/dev mode, `AppLayout.jsx` renders a role-switcher dropdown (`طالب مسجل`, `مدير الأكاديمية`, `مدير المنصة العام`) directly in the main workspace header; demo controls must be visually demarcated from production UI.
5. **Corporate vs. Academy Identity Leakage** (`05-tenant-admin-dashboard.png`): A `company` tenant (`TechCorp Egypt`) displays `"دليل إطلاق الأكاديمية"` and `"تسجيل حضور اليوم"` alongside corporate rooms (`HR & Policies`, `Sales Enablement`, `Engineering Hub`). Conversely, `solo_instructor` mode hardcodes الأستاذة وسام copy (`TenantAdminApp.jsx:325,339`).

---

## 4. Verified Technical Problems & Concrete Defects

### 4.1 Critical & High-Severity Functional Bugs

| # | Severity | Area | Exact Code Reference | Concrete Finding |
|---|---|---|---|---|
| 1 | **Critical** | Broken Super Admin API Call | `01-Frontend-Web/src/pages/SuperAdminApp.jsx:428` | `CreateTenantModal` calls `api.createTenant(form)`, which **does not exist** in `01-Frontend-Web/src/services/api.js` (only `api.createOrganization` exists). Submitting the modal fails at runtime. |
| 2 | **Critical** | Backend Runtime Crash (Undefined Method) | `02-Backend-API/app/Http/Controllers/Api/V1/GuardianConsentController.php:29-31` | Calls `$this->organization($request)` for `organization_owner`/`organization_admin`, but `GuardianConsentController` never defines `organization()` and route `GET /api/v1/guardian-consents` (`routes/api.php:185`) has no `organization.context` middleware. |
| 3 | **High** | React Rules of Hooks Violations | `01-Frontend-Web/src/pages/MarketplacePages.jsx:272-302`, `01-Frontend-Web/src/components/StudentMarketplaceOperations.jsx:156-167` | Both `AcademyProfilePage` and `StudentCourseWorkspace` invoke `useState`/`useMemo`/`useEffect` **after** conditional early `return` statements, risking React hook-order crashes when loading/authorization state flips. |
| 4 | **High** | Broken Public Preview Link | `01-Frontend-Web/src/components/MarketplaceAdminOperations.jsx:96` | `"Preview Public Page"` links to `/marketplace?academy=${academy.slug}`, which redirects to `/courses` and discards the query parameter instead of opening `/academies/${academy.slug}`. |
| 5 | **High** | Hardcoded Fake WhatsApp Number | `01-Frontend-Web/src/pages/MarketplacePages.jsx:400` | Every public academy storefront's WhatsApp CTA points to hardcoded `https://wa.me/201000000000` instead of `academy.phone`. |
| 6 | **High** | True/False Quiz Answer Case Mismatch | `01-Frontend-Web/src/components/AssignmentsQuizzesOperations.jsx:358,831,840` | Bulk CSV import stores `"True"` / `"False"` (capitalized), whereas the quiz editor radio buttons compare against `"true"` / `"false"` (lowercase), causing imported True/False answers to appear unselected. |
| 7 | **High** | Dead / Broken Video Progress Component | `01-Frontend-Web/src/components/SmartVideoProgressTracker.jsx:2,24-59` | Never imported anywhere; imports non-existent `apiService` from `api.js`; calls non-existent `getVideoProgress`/`saveVideoProgress`; `currentSecondsRef.current` is never updated. |
| 8 | **Medium** | Full-Page Reload Links Inside SPA | `TenantAdminApp.jsx:341,355,388,411,477,492,535`, `LearningOperations.jsx:418,425,435,439,458`, `MarketplaceAdminOperations.jsx:43` | Raw `<a href="/...">` and `window.location.assign()` trigger full document reloads, clearing React state and forcing full re-bootstrap. |
| 9 | **Medium** | Integration Test Script Broken by Missing File | `01-Frontend-Web/scripts/validate-integration.mjs:319` | Fails with `ENOENT: /app/applet/03-Mobile-App/.env.example` because `.env.example` was consolidated at repo root. |

### 4.2 Hardcoded / Fabricated Metrics, Fake AI, and Non-Wired Controls

| # | Area | Exact Code Reference | Finding |
|---|---|---|---|
| 1 | **Hardcoded Fake AI Quiz Generator** | `01-Frontend-Web/src/components/AssignmentsQuizzesOperations.jsx:411-603` | Labeled `"AI Question Generator"` / `"المساعد الذكي"`, but actually runs a 600ms `setTimeout` returning 3 static client-side templates (Kaana grammar, React hooks, or generic string interpolation). Zero LLM/backend integration. |
| 2 | **Fabricated Guardian Grades & Quiz Scores** | `01-Frontend-Web/src/components/AttendanceOperations.jsx:795-855` | When API returns empty assignments or quizzes for a child, UI displays fake graded records (`95 / 100` "Software Architecture Project" and `19 / 20 (95%)` "Software Engineering & AI Assessment") instead of an empty state. |
| 3 | **Fabricated Student Gamification & Progress** | `01-Frontend-Web/src/components/LearningOperations.jsx:225-254,306,331-398` | Hardcodes `"4 Consecutive Days"` streak, `"68% completed"`, `"480 XP"`, `"Rank #2"`, fake classmates (`أحمد سامي 620 XP`, `مريم خالد 450 XP`), and displays `data.files?.length || 1` as certificate count. |
| 4 | **Fabricated Member KPIs** | `01-Frontend-Web/src/pages/TenantAdminApp.jsx:774-777,810` | `MembersPage` hardcodes `"1,284"` total members, `"342"` active now, `"18"` pending requests, `"84%"` storage used, and `"2 hours ago"` last seen. |
| 5 | **Hardcoded Fallback Counts** | `TenantAdminApp.jsx:439` (`events?.length || 2`), `EndUserApp.jsx:214,218` (`room.members || 24`, `room.files || 8`) | Displays fake non-zero counts when real data arrays are empty. |
| 6 | **Hardcoded Wesam Copy in Generic Solo Mode** | `TenantAdminApp.jsx:325,339` | Generic `solo_instructor` onboarding hardcodes `"عشر وحدات منظمة بانتظار محتوى الأستاذة وسام"` and `"إضافة دروس النحو"`. |
| 7 | **Unadvertised / Missing Promised Features on Public Copy** | `MarketplacePages.jsx:200`, `public/landing/script.js:35,39,557-567` | Seller page advertises `"Discount codes and promotions"` (no voucher/coupon system exists); landing page advertises `"AI-Generated Tasks"`, `"Cohort Leaderboard"`, and `"Instant Guardian WhatsApp/SMS"` (none backed by real production features yet). |
| 8 | **Non-Interactive Buttons & Controls** | `EndUserApp.jsx:583` (Preview btn), `TenantAdminApp.jsx:603,605,735-736,812,833,967,1247-1272`, `SuperAdminApp.jsx:317,326-360`, `MarketplaceAdminOperations.jsx:113` | Buttons rendered with no `onClick`/`onChange` handlers (Export CSV, Mark all read, Choose Image, ContentFilters, FilterBar, Pricing Edit, room lock/share icons). |

### 4.3 Duplicated & Dead Components
- `EndUserApp.jsx:242-287`: Unused legacy `ProtectedFiles` (contains hardcoded `192.168.1.42` and `annual-budget-report.pdf`) duplicated alongside `ProtectedFilesSecure` (lines 289–587).
- `EndUserApp.jsx:9`: Imports `MeetingsPage` and `StudentCoursesPage` from `LearningOperations.jsx` without rendering them.
- `TenantAdminApp.jsx:852-860,1209-1212`: Dead stub components `AnalyticsPage`, `SecurityPage`, `LegacySubscriptionPage`.
- `SuperAdminApp.jsx:143-159,274-288`: Dead components `TenantsPage`, `LegacySubscriptionsPage`; hardcoded `Pricing` page (`326-360`) disconnected from `/admin/pilot-plans`.
- `LearningOperations.jsx:45-96` vs `MarketplaceAdminOperations.jsx:312-742`: Duplicate course/batch/booking management implementations (one backed by local `LearningContext`, one by `MarketplaceContext`).

### 4.4 Wesam Grammar Academy Disconnection
- **Backend already provisions real data**: `02-Backend-API/app/Services/Provisioning/WesamGrammarAcademyProvisioner.php` + `WesamGrammarAcademyPublisher.php` seed the organization, academy profile, course, 20 `CourseModule`s, 70 `CourseLesson`s, `LessonTemplate`, `QuestionBankCategory`s, and 10 `Quiz`zes with `QuizQuestion`s in PostgreSQL.
- **Frontend ignores backend**: `01-Frontend-Web/src/pages/WesamNahwJourneyPage.jsx:33-61,119,149,497,666-701` renders entirely from static `wesamNahwJourneyData.js`, exposes 4 MP4 videos and 2 PDFs openly in `/public/resources/nahw/*` with direct `<a download>`, evaluates 60 practice questions client-side with answer keys in the JS bundle, stores progress exclusively in `localStorage`, and renders hardcoded demo student analytics (`"مرحبًا يا سلمى"`, `32%`, `420` points).

---

## 5. Backend, Database, Mobile & Deployment Audit

### 5.1 Backend Strengths to Preserve (`02-Backend-API`)
- Clean versioned `/api/v1` REST design (`routes/api.php`, 509 lines) with Sanctum tokens + rotating HttpOnly refresh cookies (`AuthController.php:233-246`).
- Strong tenant context middleware (`ResolveOrganizationContext.php`) + RBAC permission middleware (`RequirePermission.php`) + plan module gating (`RequireModule.php`).
- Comprehensive domain schema across **34 PostgreSQL migrations** covering multi-tenancy, rooms, content items, file assets + quarantine, courses, modules, lessons, batches, bookings, enrollments, lifetime recorded access, assignments, quizzes, attendance + QR tokens, guardian links + consent registry, Paymob payments + webhooks + refunds + reconciliation, certificates, notifications, outbox, push device tokens, and provider applications.
- **42 PHPUnit Feature test suites** covering tenant isolation, RBAC audit, content security, Paymob rehearsal/reconciliation, guardian consent, malware scanning, Wesam provisioning/publication, and account deletion.

### 5.2 Mobile App Compatibility (`03-Mobile-App`)
- Flutter app uses Riverpod + Dio + GoRouter + `flutter_secure_storage` + Firebase Messaging/Crashlytics (`pubspec.yaml:9-28`), aligned to `01-Frontend-Web/docs/mobile-openapi.json` and `03-Mobile-App/WEB_MOBILE_FEATURE_MAPPING.md`.
- **9 pre-captured store preview screenshots** exist under `03-Mobile-App/previews/screenshots/store-ready-preview-set/`.
- **Backward Compatibility Mandate**: All `/api/v1` response envelopes (`ApiResponse::success`), auth refresh cookie/body contracts, deep-link manifest (`/meta/deep-links`), and offline cache policy (`/meta/offline-cache-policy`) must remain strictly backward-compatible when evolving web features.

### 5.3 Deployment & Railway-to-VPS Readiness Gaps
1. **Production PHP Server Defect**: `02-Backend-API/Dockerfile:1` uses `php:8.3-cli-alpine` and `entrypoint.sh:129` executes **`php artisan serve --host=0.0.0.0 --port="$PORT"`** (single-threaded PHP dev server — unsuitable for production VPS traffic). Must be migrated to **PHP-FPM + Nginx** (or FrankenPHP/Octane) behind TLS.
2. **Hardcoded Railway Dependencies**:
   - `02-Backend-API/entrypoint.sh:15,20`: Railway-specific error copy and assumptions.
   - `01-Frontend-Web/server.js:34`: CSP `connect-src` hardcodes `https://*.up.railway.app`.
   - `01-Frontend-Web/railway.json`, `01-Frontend-Web/nixpacks.toml`, `02-Backend-API/railway.json`: Railway descriptors.
   - `DEPLOYMENT_GUIDE.md`: Still lists Koyeb/Render/Railway/PlanetScale/Supabase/Cloudflare Pages instead of a self-hosted VPS topology (Nginx + PHP-FPM + PostgreSQL + Redis + Supervisor/systemd + S3/R2/MinIO + ClamAV + automated backups).
3. **Configuration Defaults Requiring Production Hardening**:
   - `02-Backend-API/config/cors.php:8`: Defaults `CORS_ALLOWED_ORIGINS` to `http://localhost:5173`.
   - `02-Backend-API/config/aio.php:7-10`: Defaults `cookie_secure=false`, `redis_required=false`, `frontend_url=http://localhost:5173`.
   - `02-Backend-API/config/malware_scanner.php:12`: Defaults to `clamav` (`127.0.0.1:3310`) — VPS deployment must run `clamav-daemon` or explicitly configure the scanner service.
4. **Documentation Discrepancies**:
   - `DEPLOYMENT_GUIDE.md:10` suggests PlanetScale (MySQL) / Supabase, contradicting `entrypoint.sh:19-22` (strict PostgreSQL) and non-negotiable rules.
   - `01-Frontend-Web/scripts/validate-integration.mjs:319` expects `03-Mobile-App/.env.example`, which no longer exists.

---

## 6. Execution Evidence & Environment Limitations

### 6.1 Tests & Validations Executed in This Environment
| Check | Command | Result | Evidence |
|---|---|---|---|
| Frontend Production Build | `npm --prefix 01-Frontend-Web run build` (`compile_applet`) | **PASSED** | Vite 6.4.4 compiled bundle cleanly (`dist/`). |
| Marketplace Contract Check | `node 01-Frontend-Web/scripts/validate-marketplace.mjs` | **PASSED** | `6 courses, 5 batches, 3 academies, 20 Wesam grammar units, and 60 practice questions.` |
| Production Guard Check | `node 01-Frontend-Web/scripts/validate-production.mjs` | **PASSED** | `routes, roles, tenant scoping, account UX, truthful claims, demo controls, responsive behavior, token storage, and server headers.` |
| Cross-App Integration Check | `node 01-Frontend-Web/scripts/validate-integration.mjs` | **FAILED (Exit 1)** | `ENOENT: open '/app/applet/03-Mobile-App/.env.example'` at line 319. |
| Browser Smoke & Visual Audit | `playwright-cli` (Chromium `1440x900`) | **PASSED (0 console errors)** | Captured 6 screenshots in `.aistudio/artifacts/computer_use/01..06-*.png` and inspected visual layout. |
| Frontend Dependency Audit | `npm --prefix 01-Frontend-Web audit --omit=dev` | **BLOCKED (ENOLOCK)** | Repo uses `pnpm-lock.yaml`; `pnpm` and `package-lock.json` are not present in this container. |

### 6.2 Runtime & Tooling Limitations (Explicit Disclosure)
The current execution container has `node v22.23.5`, `npm 10.9.9`, `bun`, `nginx`, and `git`, but **does NOT have**:
- `php` / `composer` → Laravel PHPUnit suite (42 feature tests), `vendor/bin/pint`, and `composer audit` **could not be executed** here.
- `psql` / PostgreSQL server / `redis-cli` → Live migration verification and PostgreSQL integration tests **could not be executed** here.
- `flutter` / `dart` → Flutter `analyze` and widget/unit tests **could not be executed** here.
- `docker` → Container build verification **could not be executed** here.
- `.git` metadata → Workspace snapshot has no `.git` directory, so branch creation (`feature/academy-first-evolution`) and `git diff` / PR commands must be executed in a full git checkout or CI runner.

All unexecuted Laravel and Flutter checks are strictly classified as **Implemented but not verified** (never reported as passed).
