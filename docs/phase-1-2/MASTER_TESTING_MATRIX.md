# Phase 1.2 — Master Testing Matrix

| ID | Category | Test Area / Scenario | Environment | Result | Evidence / Linked Artifact |
|---|---|---|---|---|---|
| **TM-01** | Frontend Validation | Marketplace catalog & Wesam grammar integrity | Node 22 (`validate-marketplace.mjs`) | **PASS** | 6 courses, 5 batches, 3 academies, 20 units, 60 questions |
| **TM-02** | Frontend Security & Prod Guards | Routes, RBAC, tenant scoping, demo gating, token storage | Node 22 (`validate-production.mjs`) | **PASS** | All production guard assertions green |
| **TM-03** | API Contract Alignment | Frontend `api.js` vs Laravel `routes/api.php` | Node 22 (`validate-integration.mjs`) | **PASS** | 100% route alignment verified |
| **TM-04** | Unit Regression | Quiz CSV/TF, WhatsApp phone, org type, Upgrade CTA, video 85%, Corporate nav, `safeCount`, `TIMEOUT` error | Node 22 (`tests/phase1Helpers.test.mjs`) | **PASS (9/9)** | 9 passed, 0 failed (`138.9ms`) |
| **TM-05** | Production Build | `VITE_USE_MOCK_API=false VITE_SHOW_DEMO_ACCOUNTS=false vite build` | Node 22 / Vite 6.4.6 | **PASS** | `1665` modules built in `5.66s` |
| **TM-06** | Responsive Matrix | All 8 viewports (`360`, `390`, `430`, `768`, `1280`, `1366`, `1440`, `1920`) | Playwright Chromium (Mock Preview) | **PASS** | `0px` horizontal overflow, `0` broken images |
| **TM-07** | Dark Mode & Contrast | `.stitch-help-link` contrast (`BUG-1204`) | Playwright Chromium | **PASS (Fixed)** | `rgb(239,239,239)` -> `rgba(0,0,0,0)` (~13.8:1 AAA) |
| **TM-08** | Dark Mode Surfaces | Student Rooms (`BUG-1208`), Assignments & Quizzes (`BUG-1212`) | Playwright Chromium | **PASS (Fixed)** | `rgb(255,255,255)` -> `rgb(11,11,11)` (`after-01`–`after-03`) |
| **TM-09** | Accessibility | Modal `Escape` key & `aria-labelledby` (`BUG-1205`), Theme `aria-pressed` (`BUG-1206`) | Playwright Chromium | **PASS (Fixed)** | `aria-labelledby="_r_0_"`, `Escape` closes dialog, `aria-pressed="true"` |
| **TM-10** | Corporate Isolation | Corporate Tenant (`TechCorp Egypt`) nav filtering (`BUG-1209`) | Playwright Chromium + Unit | **PASS (Fixed)** | Sidebar `21` -> `10` corporate items (`after-05`) |
| **TM-11** | Preview Stability | `/end-user/files` protected content viewer (`BUG-1213`) | Playwright Chromium | **PASS (Fixed)** | Console errors `2` -> `0` |
| **TM-12** | Auth & Network Resilience | Single-flight refresh lock (`BUG-1201`), 30s timeout (`BUG-1202`), `OrganizationContext` `.catch` (`BUG-1211`), safe `ErrorBoundary` (`BUG-1203`), localized `DataGate` (`BUG-1207`) | Code + Unit + Build | **PASS (Code/Unit)** | Live 401 rotation E2E pending staging |
| **TM-13** | Backend Security Audit | Composer `31` advisories / `6` packages (`CI-1201`) | External GitHub / PHP 8.3 | **NOT EXECUTED** | `composer.lock` & PHP absent in container |
| **TM-14** | Frontend Lockfile CI | `pnpm install --frozen-lockfile` (`CI-1202`) | External GitHub / `pnpm@11.19.0` | **NOT EXECUTED** | `pnpm-lock.yaml` & `pnpm` absent in container |
| **TM-15** | Backend PHPUnit Suite | `184` tests (`178` Feature + `6` Unit), `0` warnings (`CI-1203`) | External GitHub / PHP 8.3 + PG 17 | **NOT EXECUTED** | 181-boot warning signature diagnosed |
| **TM-16** | Live Full-Stack E2E | React + Laravel 13 + PostgreSQL 17 + Redis | Staging VPS / CI | **NOT EXECUTED** | Backend/DB runtimes absent in container |
| **TM-17** | Mobile Flutter CI | `flutter analyze` + `flutter test` (`3.44.8`) | External GitHub / Flutter | **NOT EXECUTED** | Flutter SDK absent in container |
| **TM-18** | Human UAT | Real Academy Owners, Instructors, Students, Guardians, Corporate Admin | Staging VPS | **PENDING** | Runbook ready (`14_HUMAN_UAT_RUNBOOK.md`) |
