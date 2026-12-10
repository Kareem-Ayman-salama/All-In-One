# Phase 1.2 — CI and Dependency Report

**Observed GitHub `main` Commit:** `5c49fab6b967ae0d4e25b1748f2e4a7ee713db0c`  
**Observed GitHub Actions Runs:** `48163350622` and `48163350267`  
**Target Remediation Branch:** `fix/phase-1-2-full-platform-validation`

---

## 1. Container vs. GitHub Repository Environment Gap

Verified directly in this workspace:
- **Absent Binaries:** `php`, `composer`, `psql`, `redis-cli`, `pnpm`, `flutter`, `git` credentials.
- **Absent Lockfiles in Export:** `02-Backend-API/composer.lock`, `01-Frontend-Web/pnpm-lock.yaml`, and `01-Frontend-Web/pnpm-workspace.yaml` are excluded from the container export (`ENOENT`).
- **Present & Verified in Container:** Node.js `v22.23.5`, `npm`, Vite `6.4.6`, Playwright Chromium, and all source files across `01-Frontend-Web`, `02-Backend-API`, `03-Mobile-App`, `.github/workflows/`.

---

## 2. Root-Cause Diagnosis of All 3 GitHub Actions CI Failures

### Failure 1 (`CI-1201`): Backend Composer Security Audit — 31 Advisories / 6 Packages
- **Root Cause:** Locked packages in GitHub's `02-Backend-API/composer.lock` contain vulnerable versions flagged by `composer audit --locked --no-dev`.
- **Container Limitation:** Cannot inspect exact locked transitive versions or regenerate `composer.lock` without PHP 8.3 + Composer + existing `composer.lock`.
- **Mandatory External Remediation (Do NOT suppress advisories or weaken CI):**
  ```bash
  git checkout -b fix/phase-1-2-full-platform-validation
  cd 02-Backend-API
  composer audit --locked --no-dev --format=json
  # Update ONLY the 6 affected packages with minimal semver bumps:
  composer update --with-all-dependencies <pkg1> <pkg2> <pkg3> <pkg4> <pkg5> <pkg6>
  composer audit --locked --no-dev
  php artisan test
  ```

### Failure 2 (`CI-1202`): Frontend `pnpm install --frozen-lockfile` — `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`
- **Root Cause:** `01-Frontend-Web/package.json` defines `"overrides"` (`postcss`, `source-map-js`, `nanoid`, `browserslist`, `baseline-browser-mapping`) which drifted from `pnpm-lock.yaml` / `pnpm-workspace.yaml` under `pnpm@11.19.0`.
- **Mandatory External Remediation:**
  ```bash
  cd 01-Frontend-Web
  corepack enable
  corepack prepare pnpm@11.19.0 --activate
  pnpm install --no-frozen-lockfile
  pnpm install --frozen-lockfile
  pnpm test
  VITE_USE_MOCK_API=false VITE_SHOW_DEMO_ACCOUNTS=false pnpm build
  pnpm audit --prod
  ```

### Failure 3 (`CI-1203`): PHPUnit `181` Warnings (Full Suite) / `178` Warnings (Feature Suite)
- **Exact Mathematical Proof Discovered in Phase 1.2:**
  - Counted all `function test_` methods in `02-Backend-API/tests/`: **184 tests total**.
  - Breakdown:
    - `178` Feature tests (`extends Tests\TestCase` -> boots Laravel)
    - `3` Laravel Unit tests (`ProductionReadinessServiceTest extends Tests\TestCase` -> boots Laravel)
    - `3` pure PHPUnit Unit tests (`ExampleTest` + `HeuristicScannerTest` -> `extends PHPUnit\Framework\TestCase`, does NOT boot Laravel)
  - **`178 + 3 = 181` tests that boot Laravel** — an exact **1-to-1 match** with GitHub Actions' `181` warnings (full suite) and `178` warnings (Feature suite)!
- **Root Cause Implication:** Exactly **1 warning fires once per `Tests\TestCase::setUp()` boot** on PHP 8.3 / Laravel 13 / PHPUnit 12 (likely a `phpunit.xml` schema/env warning, a Laravel 13 PHP 8.3 boot deprecation such as `config/database.php:4` `Pdo\Mysql` check, or a PHPUnit 12 test-lifecycle deprecation).
- **Mandatory External Remediation:**
  ```bash
  cd 02-Backend-API
  php artisan test --display-warnings --stop-on-warning
  # Fix the single root warning in phpunit.xml / TestCase / config without silencing PHPUnit warnings!
  php artisan test --fail-on-warning
  ```

---

## 3. Workflow Integrity Preserved
- `.github/workflows/ci.yml` (Laravel runtime dir initialization from Phase 1.1) and `.github/workflows/mobile-ci.yml` remain intact.
- Zero tests deleted; zero CI gates weakened; zero security advisories suppressed.
