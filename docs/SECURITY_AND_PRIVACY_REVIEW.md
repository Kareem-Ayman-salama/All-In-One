# Security & Privacy Review — AIN Platform

**Audit Date:** 2026-12-06  
**Baseline Commit:** `8f5cf523033dfe290bb18755f93173a8b498c310` (`main`)  
**Scope:** Static source-code security & privacy audit across `01-Frontend-Web`, `02-Backend-API` (Laravel 13 + Sanctum + PostgreSQL), `03-Mobile-App` (Flutter), and deployment configurations.

> **Execution Caveat:** PHP, Composer, PostgreSQL, Redis, Flutter, and Docker are not installed in this inspection container, so backend penetration tests, PHPUnit security suites, and `composer audit` could not be executed live. All findings below are backed by exact source-code references (`file:line`) verified directly in the repository.

---

## 1. Threat Model & Trust Boundaries

AIN handles multi-tenant academy records, instructor intellectual property (videos/PDFs/quizzes), student academic histories, **minor learner data**, guardian consent records, and payment transactions via Paymob.

Key trust boundaries:
1. **Unauthenticated Public Edge** (`/landing/index.html`, `/api/v1/public/*`, `/api/v1/payments/webhooks/paymob`, signed content URLs).
2. **Authenticated Tenant Boundary** (`/api/v1/organizations/{organization}/*` guarded by `ResolveOrganizationContext` + `RequirePermission`).
3. **Cross-Tenant & Role Boundary** (`student` / `guardian` / `instructor` / `organization_admin` / `organization_owner` / `super_admin`).
4. **Media & Assessment Integrity Boundary** (signed stream URLs, watermark attribution, quiz answer-key isolation, upload malware scanning).
5. **Privacy & Minor Protection Boundary** (device tracking policy, data export/deletion, guardian consent verification).

---

## 2. Verified Security & Privacy Findings

### High Severity

#### SEC-01 — Broken Authorization on Organization Live Meetings (Cross-Batch Exposure)
- **Location:** `02-Backend-API/routes/api.php:451`, `02-Backend-API/app/Http/Controllers/Api/V1/LiveMeetingController.php:89-105`
- **Status:** Verified in code (unfixed)
- **Detail:** `GET /api/v1/organizations/{organization}/meetings/upcoming` runs under `ResolveOrganizationContext` (which allows any active member of the organization, including students) but lacks a `permission:` middleware. Inside `LiveMeetingController::upcoming`, line 92 sets `$isOrgAdmin = $request->attributes->has('active_organization')`. Because `ResolveOrganizationContext` always attaches `active_organization` for every active member, `$isOrgAdmin` evaluates to `true` for **every student in the organization**.
- **Impact:** Any enrolled student in an academy can query `/organizations/{org}/meetings/upcoming` and retrieve **all** organization live meetings across batches they are not enrolled in, including Zoom/Google Meet join URLs and meeting passcodes.
- **Remediation:** Check the member's actual role/permission (`$membership->role` or `permission:meetings.view_all` vs enrolled-batch filtering) instead of `$request->attributes->has('active_organization')`. Restrict students strictly to meetings belonging to their active enrolled batches.

#### SEC-02 — Broken Authorization on Payment Reconciliation Endpoint
- **Location:** `02-Backend-API/app/Http/Controllers/Api/V1/PaymentController.php:261-271`
- **Status:** Verified in code (unfixed)
- **Detail:** In `PaymentController::reconciliation`, when a non-super-admin omits the `organization_id` query parameter, lines 263–266 default `$targetOrgId` to the user's first active organization membership **without** calling `canManageOrganizationPayments($user, $targetOrgId)` (which is only checked in the `else` branch when `organization_id` is explicitly passed).
- **Impact:** A regular student or low-privilege member can call `GET /api/v1/payments/reconciliation` (without `organization_id`) to read the academy's financial reconciliation records and even pass `auto_fix=true` to mutate payment reconciliation states.
- **Remediation:** Always validate `canManageOrganizationPayments($user, $targetOrgId)` (or require explicit `permission:payments.reconcile` / admin role) regardless of whether `organization_id` was provided or inferred. Never allow `GET` requests to perform state mutations (`auto_fix=true`); move reconciliation repair to a `POST` endpoint with strict RBAC and audit logging.

#### SEC-03 — Runtime Crash Blocking Admin Oversight of Guardian Consents
- **Location:** `02-Backend-API/app/Http/Controllers/Api/V1/GuardianConsentController.php:29-31`, `02-Backend-API/routes/api.php:185`
- **Status:** Verified in code (unfixed)
- **Detail:** `GET /api/v1/guardian-consents` is registered outside `ResolveOrganizationContext`, and when called by an `organization_owner` or `organization_admin`, `GuardianConsentController::index` invokes `$this->organization($request)`, a method that does not exist on the controller.
- **Impact:** Academy owners and administrators hit a 500 error when attempting to audit or manage minor guardian consents, blocking minor-compliance governance.
- **Remediation:** Move organization-scoped consent listing under `/api/v1/organizations/{organization}/guardian-consents` (with `permission:guardians.manage` or explicit membership verification) or resolve the admin's verified organization membership explicitly from `OrganizationMember` before scoping the query.

---

### Medium Severity

#### SEC-04 — RBAC Permission Mismatch on Announcement Updates & Deletions
- **Location:** `02-Backend-API/routes/api.php:257-260`
- **Status:** Verified in code (unfixed)
- **Detail:** `PATCH /announcements/{announcement}` and `DELETE /announcements/{announcement}` both enforce `permission:announcements.create` rather than `announcements.update` and `announcements.delete`.
- **Impact:** Any role granted announcement creation rights can also edit or delete announcements created by administrators or other instructors.
- **Remediation:** Enforce `permission:announcements.update` on `PATCH` and `permission:announcements.delete` on `DELETE`, and enforce creator-or-admin ownership checks in the controller.

#### SEC-05 — Device Privacy Policy Contradiction (Hardware Fingerprinting)
- **Location:** `02-Backend-API/config/device_policy.php:15-19` vs `01-Frontend-Web/src/components/SecureContentProtectionWrapper.jsx:21-60`
- **Status:** Verified in code (unfixed)
- **Detail:** Backend policy explicitly places `hardware_fingerprinting` under `disallowed_practices`, committing to privacy-respecting device binding. However, `SecureContentProtectionWrapper.jsx:21-60` implements `generateWebFingerprint()` by hashing HTML5 Canvas pixel output, `navigator.hardwareConcurrency`, `navigator.deviceMemory`, and screen color depth.
- **Impact:** Policy violation and potential regulatory/privacy risk (especially for minor learners under COPPA/GDPR-K/Egyptian PDPL principles).
- **Remediation:** Replace canvas/hardware fingerprinting with an explicit, user-visible, randomly generated per-browser installation UUID stored in `localStorage`/IndexedDB (or HttpOnly device cookie) bound to the authenticated Sanctum session, matching `config/device_policy.php` and allowing users to revoke devices cleanly in Account Settings.

#### SEC-06 — Hardcoded Railway Wildcard in CSP & Insecure Local Defaults
- **Location:** `01-Frontend-Web/server.js:34`, `02-Backend-API/config/cors.php:8`, `02-Backend-API/config/aio.php:7-10`
- **Status:** Verified in code (unfixed)
- **Detail:**
  - `01-Frontend-Web/server.js:34` hardcodes `connect-src 'self' https: https://*.up.railway.app ...`, permitting outbound connections to any Railway app and overly broad `https:`.
  - `02-Backend-API/config/cors.php:8` falls back to `http://localhost:5173` if `FRONTEND_URL` is unset.
  - `02-Backend-API/config/aio.php:7-10` defaults `cookie_secure` to `false` and `redis_required` to `false`.
- **Impact:** Weakened egress restriction in CSP, legacy Railway dependency, and risk of insecure cookies or non-atomic cache/rate-limiting on misconfigured VPS deployments.
- **Remediation:** Inject the exact API origin via `API_PUBLIC_ORIGIN` in `server.js` CSP (removing `*.up.railway.app` and broad `https:` where feasible), fail fast in production if `FRONTEND_URL` is unset, enforce `SESSION_SECURE_COOKIE=true` and `AIO_COOKIE_SECURE=true` in production `.env`, and require Redis in production.

#### SEC-07 — Publicly Accessible Wesam Media Assets & Client-Side Quiz Answer Keys
- **Location:** `01-Frontend-Web/src/pages/WesamNahwJourneyPage.jsx:33,61,149`, `01-Frontend-Web/public/resources/nahw/*`, `01-Frontend-Web/src/data/wesamNahwJourneyData.js`
- **Status:** Verified in code (unfixed)
- **Detail:** Four MP4 videos and two PDFs live directly under `public/resources/nahw/` (served publicly without authentication or signed URLs), and all 60 practice quiz answer keys are bundled into the client-side JavaScript.
- **Impact:** Anyone can download the media directly or inspect quiz answers in DevTools. While acceptable only for an explicitly labeled public free-preview unit, it cannot serve as the production pattern for paid courses.
- **Remediation:** Clearly keep only Unit 1 as an intentionally public free preview; migrate paid units 2–20 to backend `ContentController` signed streaming and `QuizController` server-side grading (which already strips `correct_answer` in `QuizController::studentShow`).

#### SEC-08 — Bearer-Less Signed Stream URL Window
- **Location:** `02-Backend-API/app/Http/Controllers/Api/V1/ContentController.php:374-397`
- **Status:** Verified in code (design trade-off to harden)
- **Detail:** `ContentController::viewSigned` correctly validates a 5-minute Laravel signed URL and blocks quarantined files, which enables native HTML `<video>` / PDF streaming without custom Authorization headers. However, because the endpoint is bearer-less, a copied URL remains playable for up to 5 minutes from another browser/IP.
- **Remediation:** Reduce signed TTL to 60–120 seconds for range/manifest handoffs (or adopt short-lived HLS/DASH segment signing with HttpOnly session cookie verification on same-site subdomain) and log IP/user-agent anomalies on repeated multi-IP access to the same signed token.

#### SEC-09 — Unexposed Self-Service Privacy Endpoints & Native `window.confirm`
- **Location:** `02-Backend-API/app/Http/Controllers/Api/V1/PrivacyController.php`, `01-Frontend-Web/src/pages/AccountSettings.jsx:286`, `AssignmentsQuizzesOperations.jsx:1447`, `StudentBookingPage.jsx:106`
- **Status:** Verified in code (unfixed)
- **Detail:** Backend `PrivacyController` implements `GET /api/v1/privacy/export`, `POST /api/v1/privacy/deletion-request`, and `DELETE /api/v1/privacy/deletion-request`, but `AccountSettings.jsx` provides no UI for learners or guardians to exercise data portability or deletion rights. Additionally, 3 components call native `window.confirm`, which behaves poorly inside embedded WebViews/iframes and breaks accessible RTL styling.
- **Remediation:** Add a "Privacy & Data Rights" section in `AccountSettings.jsx` wired to `PrivacyController`, and replace `window.confirm` calls with an accessible React modal dialog.

---

## 3. Verified Safeguards Already in Place

The following security controls were verified directly in the backend and frontend codebase and **must be preserved**:

| Control | Evidence (`file:line`) | Assessment |
|---|---|---|
| Tenant Context Isolation | `02-Backend-API/app/Http/Middleware/ResolveOrganizationContext.php:14-53` | Enforces active organization + active membership on tenant routes. |
| Permission Middleware | `02-Backend-API/app/Http/Middleware/RequirePermission.php` | Centralized RBAC permission gate on protected routes (fix SEC-04 mismatch). |
| Payment Status Ownership & Secret Check | `02-Backend-API/app/Http/Controllers/Api/V1/PaymentController.php:290-316` | Uses constant-time `hash_equals` on `client_secret_hash` or Sanctum owner/admin check. |
| Paymob Webhook HMAC & Idempotency | `02-Backend-API/app/Http/Controllers/Api/V1/PaymentController.php:78-181` | Verifies Paymob HMAC signature and deduplicates via `payment_webhook_events`. |
| Production Block on Payment Simulation | `02-Backend-API/app/Http/Controllers/Api/V1/PaymentController.php:345` | `simulateSuccess` is strictly blocked when `app()->environment('production')`. |
| Server-Side Quiz Answer Stripping | `02-Backend-API/app/Http/Controllers/Api/V1/QuizController.php:199-205` | Strips `correct_answer` and `explanation` from student quiz payloads. |
| Upload Integrity & Malware Quarantine | `02-Backend-API/app/Http/Controllers/Api/V1/ContentController.php:150-163,207-228`, `config/content_security.php:13` | Computes SHA-256 checksum, sanitizes filenames, runs ClamAV/heuristic scanner, quarantines suspicious uploads, and gates downloads via server config. |
| Session & Token Hygiene | `02-Backend-API/app/Http/Controllers/Api/V1/AuthController.php:233-246` | Sanctum bearer tokens + rotating HttpOnly refresh cookies + Email OTP MFA for Super Admin. |
| Honest Public Protection Copy | `01-Frontend-Web/public/landing/script.js:179-187,265,367` | Avoids false claims of impossible 100% browser screenshot blocking. |

---

## 4. Honest Content Protection Posture

**Browser-based screenshot and screen-recording prevention is never absolute.** No web application can stop OS-level capture, external cameras, virtual machines, or HDMI capture cards. AIN's security architecture and marketing copy must maintain an honest, layered **deterrence and accountability** model:
1. **Access Control:** Enrollment-gated, short-lived signed streaming URLs (upgrading to segmented HLS/DASH for paid video on VPS).
2. **Traceable Deterrence:** Dynamic per-viewer watermark overlay (student name/email/ID + timestamp) rendered over videos and PDF viewers so leaks are attributable.
3. **Session & Device Governance:** Explicit device registration (UUID-based, no covert hardware fingerprinting) with configurable concurrent-session/device limits per academy.
4. **Auditability:** Content access logs (`content_access_logs`), anomaly alerts for impossible-travel or rapid multi-IP access, and instant academy-level revocation.

---

## 5. Minors Privacy, Guardian Consent & Data Governance

- **Guardian Consent Workflow:** Fix SEC-03 (`GuardianConsentController::index`), expose guardian consent grant/revoke UI in `/guardian/consents`, and enforce explicit guardian approval before minor accounts can join public cohorts or enable optional future AI features.
- **Data Minimization:** Eliminate covert canvas/hardware fingerprinting (SEC-05), avoid exposing minor PII in public marketplace endpoints, and never send minor identifiers to external third-party AI providers.
- **Data Subject Rights:** Expose `PrivacyController` export and scheduled deletion flows inside `AccountSettings.jsx` (SEC-09), paired with automated retention cleanup jobs on the VPS scheduler.

---

## 6. Dependency & Supply-Chain Audit Status

- **Frontend (`01-Frontend-Web`):** `npm --prefix 01-Frontend-Web audit --omit=dev` failed with `ENOLOCK` because the project uses `pnpm-lock.yaml` and neither `pnpm` nor `package-lock.json` is installed in this container. Security audits run in GitHub Actions (`.github/workflows/ci.yml:38`).
- **Backend (`02-Backend-API`):** `composer audit` could not be executed here because PHP/Composer are unavailable in this container; configured in `.github/workflows/ci.yml:128`.
- **Mobile (`03-Mobile-App`):** `flutter pub outdated` / dependency checks could not be executed here because Flutter/Dart are unavailable.
- **Action Required Before VPS Production:** Run `pnpm audit --prod`, `composer audit`, and `trivy`/container image scans in CI before every production deployment.
