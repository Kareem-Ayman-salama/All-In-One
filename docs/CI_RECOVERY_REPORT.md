# AIN Platform — CI Recovery Report

- **Date**: 2026-12-08
- **Workflows Audited**: `.github/workflows/ci.yml`, `.github/workflows/mobile-ci.yml`, `01-Frontend-Web/Dockerfile`, `02-Backend-API/Dockerfile`, `02-Backend-API/entrypoint.sh`

---

## 1. Frontend CI Failure: `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`

### Root Cause Analysis
1. `.github/workflows/ci.yml` runs `pnpm@11.19.0` with `pnpm install --frozen-lockfile` inside `working-directory: 01-Frontend-Web` against `01-Frontend-Web/pnpm-lock.yaml`.
2. `01-Frontend-Web/Dockerfile` copies `pnpm-lock.yaml package.json pnpm-workspace.yaml* ./` and runs `pnpm@11.19.0` `pnpm install --frozen-lockfile`.
3. In the AI Studio export, `01-Frontend-Web/pnpm-workspace.yaml` and `01-Frontend-Web/pnpm-lock.yaml` were omitted, while `01-Frontend-Web/package.json` defines `"overrides"` (`postcss`, `source-map-js`, `nanoid`, `browserslist`, `baseline-browser-mapping`).
4. In pnpm v10/v11, any difference between `overrides` / `pnpm-workspace.yaml` settings and the `settings` / `overrides` recorded inside `01-Frontend-Web/pnpm-lock.yaml` causes `pnpm install --frozen-lockfile` to abort immediately with `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`.

### Recovery Fix
- **In Workspace**: Preserved `01-Frontend-Web/package.json` dependency versions without introducing any new packages, and wired `node --test tests/phase1Helpers.test.mjs` into the `"test"` script so `pnpm test` runs all 4 suites (`validate-marketplace`, `validate-production`, `validate-integration`, and `phase1Helpers.test.mjs`).
- **On GitHub Branch `fix/phase-1-integration-and-verification`** (must be run with `pnpm@11.19.0` where `pnpm-lock.yaml` and `pnpm-workspace.yaml` are checked out from `8f5cf523`):
  ```bash
  cd 01-Frontend-Web
  git checkout 8f5cf523033dfe290bb18755f93173a8b498c310 -- pnpm-workspace.yaml pnpm-lock.yaml
  # Inspect diff on package.json overrides vs 8f5cf523; if overrides were intentionally updated, regenerate lockfile with exact CI pnpm version:
  corepack enable
  corepack prepare pnpm@11.19.0 --activate
  pnpm install --no-frozen-lockfile
  # Verify frozen lockfile and audit pass:
  pnpm install --frozen-lockfile
  pnpm audit --prod --audit-level high
  pnpm test
  VITE_API_BASE_URL=https://api.example.com/api/v1 VITE_USE_MOCK_API=false VITE_SHOW_DEMO_ACCOUNTS=false pnpm run build
  pnpm exec playwright install --with-deps chromium
  pnpm run test:e2e
  ```
- **Execution Status in Container**: `pnpm` is not installed and `01-Frontend-Web/pnpm-lock.yaml` is absent in this container. `pnpm install --frozen-lockfile` and `pnpm audit --prod` are therefore **`NOT EXECUTED`** here and MUST pass in GitHub Actions.

---

## 2. Backend CI Failure: `InvalidArgumentException: Please provide a valid cache path.` & Test Fixture Errors

### Root Cause Analysis
1. **Missing Laravel Runtime Directories**: When empty directories or `.gitignore` placeholders under `02-Backend-API/storage/framework/*` or `bootstrap/cache` are omitted during workspace export/sync (as occurred in `bf3b7e6c`), Laravel's view/file cache compiler fails immediately with `InvalidArgumentException: Please provide a valid cache path.`
2. **Missing Directory Initialization in CI & Containers**: `.github/workflows/ci.yml` had no `mkdir -p` step before `php artisan test`, and both `02-Backend-API/Dockerfile` and `02-Backend-API/entrypoint.sh` created `storage/framework/cache` without `storage/framework/cache/data` or `storage/framework/testing`.
3. **Production Bug + Schema Mismatches in Phase 1 Regression Tests (Caught Independently in Phase 1.1)**:
   - `LiveMeetingController.php:110` selected `batch:id,name,course_id` on `course_batches` (actual columns: `title`, `title_ar`).
   - `Phase1SecurityHardeningTest.php` referenced non-existent `App\Models\Enrollment`, `GuardianConsent::STATUS_ACTIVE`, `CourseBatch.name`, `Announcement.author_id/status`, and omitted required `NOT NULL` columns (`Course.created_by`, `CourseBatch.room_id/start_date/end_date/schedule`, `CourseEnrollment.booking_id/access_starts_at/access_ends_at`, and `OrganizationSubscription`).

### Recovery Fixes Applied in Workspace
1. Verified all 7 `.gitignore` placeholders exist in `02-Backend-API/`:
   - `storage/framework/cache/.gitignore`
   - `storage/framework/cache/data/.gitignore`
   - `storage/framework/sessions/.gitignore`
   - `storage/framework/views/.gitignore`
   - `storage/framework/testing/.gitignore`
   - `storage/logs/.gitignore`
   - `bootstrap/cache/.gitignore`
2. Added an explicit `Ensure Laravel runtime directories` step to `.github/workflows/ci.yml` right before `php artisan test`:
   ```yaml
   - name: Ensure Laravel runtime directories
     run: |
       mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/framework/testing storage/logs bootstrap/cache
       chmod -R 775 storage bootstrap/cache
   ```
3. Updated `02-Backend-API/Dockerfile` and `02-Backend-API/entrypoint.sh` to include `storage/framework/cache/data` and `storage/framework/testing`.
4. Fixed `LiveMeetingController.php:110`, `PaymentController.php:328`, and all 6 fixture mismatches in `Phase1SecurityHardeningTest.php`.
5. Audited PHPUnit test files for deprecated `@test` docblock annotations (PHPUnit 12 compatibility): `0` legacy `@test` annotations found across `02-Backend-API/tests/`.
- **Execution Status in Container**: `php`, `composer`, and `postgres` are not installed in this container. All backend CI steps remain **`NOT EXECUTED`** here and MUST pass in GitHub Actions.

---

## 3. Mobile CI Workflow Coverage Gap

### Root Cause Analysis
- `.github/workflows/mobile-ci.yml` previously triggered only on `03-Mobile-App/**` and `.github/workflows/mobile-ci.yml`. Backend `/api/v1` security or route edits could merge without running Mobile CI.

### Recovery Fix Applied in Workspace
- Updated `.github/workflows/mobile-ci.yml` to add `workflow_dispatch:` and trigger on:
  - `03-Mobile-App/**`
  - `02-Backend-API/routes/api.php`
  - `02-Backend-API/app/Http/Controllers/Api/**`
  - `02-Backend-API/app/Http/Resources/**`
  - `01-Frontend-Web/docs/mobile-openapi.json`
  - `.github/workflows/mobile-ci.yml`
- Verified `01-Frontend-Web/scripts/validate-integration.mjs` still passes 100% with these triggers.
- **Execution Status in Container**: `flutter` and `dart` are not installed in this container; Mobile CI remains **`NOT EXECUTED`** here and MUST pass in GitHub Actions.

---

## 4. CI Quality Gate Integrity Confirmation

- Zero existing tests were deleted.
- Zero CI quality gates (`composer validate --strict`, `vendor/bin/pint --test`, `php artisan test`, PostgreSQL `migrate:fresh --seed`, PostgreSQL Feature tests, `composer audit`, `pnpm audit --prod`, Playwright E2E, Flutter analyze/test) were disabled or weakened.
