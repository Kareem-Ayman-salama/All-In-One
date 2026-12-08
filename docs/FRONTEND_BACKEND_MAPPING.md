# AIN Platform — Frontend ↔ Backend ↔ Mobile Mapping (Phase 0)

This document maps every frontend route, service call (`01-Frontend-Web/src/services/api.js`), backend `/api/v1` endpoint (`02-Backend-API/routes/api.php`), database migration/table, and Flutter mobile surface (`03-Mobile-App/WEB_MOBILE_FEATURE_MAPPING.md`), highlighting **mismatches, broken calls, mock-only paths, and unexposed backend capabilities**.

---

## 1. API Transport & Mock-Mode Contract

- **Frontend HTTP Client**: `01-Frontend-Web/src/services/httpClient.js`
  - Reads `VITE_API_BASE_URL` and attaches `Authorization: Bearer <token>` from `sessionStorage` (`aiofront_token`, line 152) plus `X-AIO-Installation-Id`, `X-AIO-Platform: web`, and `credentials: "include"` for HttpOnly refresh cookie rotation.
  - **Mock vs Real Inconsistency in `01-Frontend-Web/src/services/api.js`**:
    - Read helpers using `endpoint(...)` fall back cleanly to mock datasets when `shouldUseMockApi()` is `true`.
    - Multiple mutation/specialized methods (`api.js:167-186,226-238,259-313,334-390,422-478,496-507,781-801`) call `httpClient(...)` directly without checking `shouldUseMockApi()`, meaning dev-mode demo testing can silently hit network errors if not guarded.
- **Backend Response Envelope**: `App\Support\ApiResponse::success($request, $data, $meta, $status)` returns `{ success: true, data, meta, requestId }`. All Flutter and Web clients rely on this envelope — **must be preserved**.

---

## 2. Route-by-Route & Endpoint Mapping

### 2.1 Public, Marketplace & Auth Surface

| Frontend Route / Component | Frontend API Call | Backend Endpoint (`02-Backend-API/routes/api.php`) | DB Tables | Mobile Surface | Status / Gap |
|---|---|---|---|---|---|
| `/` → `/landing/index.html` | `POST /public/leads` (lead modal in `script.js`) | `POST /api/v1/public/leads` (verify support/lead route) | `support_requests` | N/A (Web-first) | Landing page is outside React SPA; CSP in `server.js:34` hardcodes Railway. |
| `/courses` (`CoursesMarketplacePage`) | `marketplaceRepository` → `GET /public/courses`, `/public/categories` | `GET /api/v1/public/courses`, `/public/categories` (`routes/api.php:74-77`) | `courses`, `categories`, `course_batches` | `features/marketplace` | Wired; works in mock & live. |
| `/courses/:courseSlug` (`CourseDetailsPage`) | `getPublicCourse(id)` | `GET /api/v1/public/courses/{course}` (`routes/api.php:77`) | `courses`, `course_batches`, `instructors` | `features/courses` | **Gap**: Public course detail does not fetch/render structured `course_modules` / `course_lessons` syllabus preview. |
| `/courses/nahw-from-foundations-to-mastery/journey` (`WesamNahwJourneyPage`) | **None** (reads static `wesamNahwJourneyData.js` & `localStorage`) | Provisioned in DB via `WesamGrammarAcademyProvisioner` + `GET /organizations/{org}/courses/{course}/curriculum`, `GET /student/quizzes` | `courses`, `course_modules`, `course_lessons`, `quizzes`, `quiz_questions` | Not integrated | **Critical Gap**: Frontend completely bypasses backend curriculum, video progress, and quiz APIs. |
| `/academies`, `/academies/:academySlug` | `marketplaceRepository` → `GET /public/academies` | `GET /api/v1/public/academies`, `/public/academies/{slug}` (`routes/api.php:75-76`) | `academy_profiles`, `courses`, `instructors` | `features/marketplace` | **Bugs**: Rules of Hooks violation (`MarketplacePages.jsx:272-302`), hardcoded `wa.me/201000000000` (line 400). |
| `/login`, `/create-account`, `/forgot-password`, `/reset-password` | `authService.js` → `/auth/*` | `POST /api/v1/auth/{register,verify-email,resend-verification,login,refresh,logout,forgot-password,reset-password}` (`routes/api.php:60-72,91-97`) | `users`, `personal_access_tokens`, `user_sessions`, `verification_codes` | `features/auth` | Backend complete; frontend mock mode uses `localStorage` fallback. |
| `/booking/:courseId`, `/checkout`, `/booking/success` | `api.createBooking`, `api.checkoutPayment`, `api.getPaymentStatus` | `POST /public/courses/{course}/bookings`, `POST /payments/checkout`, `GET /payments/{id}/status`, `POST /webhooks/paymob` (`routes/api.php:78,85-86,105`) | `bookings`, `payments`, `payment_webhook_events`, `invoices`, `course_enrollments` | `features/bookings` | **Gap**: No coupon/voucher field or validation; live Paymob requires production merchant keys. |
| `/certificates/verify/:code` | `api.verifyCertificate(code)` | `GET /api/v1/certificates/verify/{code}` (`routes/api.php:79`) | `certificates` | Web + QR link | Implemented; unverified live against DB. |

---

### 2.2 Student & Guardian Portal (`/end-user/*`)

| Frontend Route / Component | Frontend API Call | Backend Endpoint | DB Tables | Mobile Surface | Status / Gap |
|---|---|---|---|---|---|
| `/end-user/home` (`MemberDashboard`) | `LearningContext` (mock/local) | `GET /student/enrollments`, `/student/assignments`, `/student/quizzes`, `/meetings/upcoming` | `course_enrollments`, `assignments`, `quizzes`, `learning_sessions` | `features/home` | **Gap**: Displays hardcoded `4-day streak`, `68%`, `480 XP`, fake leaderboard, and `files.length \|\| 1` for certificates. |
| `/end-user/courses` (`StudentMarketplaceOperations`) | `MarketplaceContext` | `GET /api/v1/student/enrollments`, `/student/bookings` (`routes/api.php:141-147`) | `course_enrollments`, `bookings` | `features/enrollments` | Wired to enrollments; lacks structured curriculum progress summary per course. |
| `/end-user/course` (`StudentCourseWorkspace`) | `api.getRoomContent`, `api.getContentViewSession` | `GET /organizations/{org}/content`, `POST /organizations/{org}/content/{id}/view-session` | `content_items`, `file_assets`, `content_access_logs` | `features/content` | **Critical Gaps**: (1) Rules of Hooks violation at line 167; (2) flat file list only — no module/lesson tree; (3) `SmartVideoProgressTracker.jsx` is dead/broken and never calls `POST /api/v1/video-progress`; (4) no student notes. |
| `/end-user/files` (`ProtectedFilesSecure`) | `api.getContentViewSession`, `api.logViewerAudit` | `POST .../content/{id}/view-session`, `GET /content-view/{content}` (signed), `POST .../viewer-audit` | `content_items`, `file_assets`, `content_access_logs` | `features/content` | Duplicate dead `ProtectedFiles` component at `EndUserApp.jsx:242-287`; bottom Preview button at line 583 has no `onClick`. |
| `/end-user/assignments` (`StudentAssignmentsPage`) | `LearningContext` → `api.getStudentAssignments`, `api.submitAssignment` | `GET /api/v1/student/assignments`, `POST /api/v1/student/assignments/{id}/submit` (`routes/api.php:190-191`) | `assignments`, `assignment_submissions` | Planned P1 | Wired via `LearningContext`. |
| `/end-user/quizzes` (`StudentQuizzesPage`) | `LearningContext` → `api.getStudentQuizzes`, `api.submitQuizAttempt` | `GET /api/v1/student/quizzes`, `GET /student/quizzes/{id}`, `POST /student/quizzes/{id}/attempt` (`routes/api.php:192-194`) | `quizzes`, `quiz_questions`, `quiz_attempts` | Planned P1 | Backend properly hides `correct_answer` pre-submission and normalizes Arabic short answers. |
| `/end-user/attendance` (`StudentAttendancePage`) | `api.getMyAttendance` | `GET /api/v1/student/attendance` (`routes/api.php:195`) | `attendance_records`, `learning_sessions` | Planned P1 | Wired; QR check-in route `/attendance/check-in` calls `POST /api/v1/attendance/check-in`. |
| `/end-user/guardian` (`StudentAttendancePage guardian={true}`) | `api.getGuardianStudents`, `getGuardianAttendance`, `getGuardianAssignments`, `getGuardianQuizzes` | `GET /api/v1/guardian/students`, `/guardian/students/{student}/{attendance,assignments,quizzes}` (`routes/api.php:196-199`) | `guardian_student_links`, `attendance_records`, `assignment_submissions`, `quiz_attempts` | Planned P2 | **Critical Gap**: Injects hardcoded fake graded items when arrays are empty (`AttendanceOperations.jsx:796-854`); lacks dedicated Guardian role shell and Guardian Consent UI (`guardian-consents/*` unexposed). |
| `/end-user/settings` (`AccountSettings`) | `authService.updateProfile`, `changePassword`, `api.getStudentDevices`, `api.requestDeviceReset`, `api.getNotificationPreferences`, `api.revokeOtherSessions` | `PATCH /auth/profile`, `POST /auth/change-password`, `GET /student/devices`, `POST /student/devices/reset-request`, `GET/PATCH /notification-preferences`, `DELETE /sessions/others` | `users`, `user_devices`, `user_sessions`, `notification_preferences` | `features/profile` | **Gap**: Backend privacy endpoints (`GET /privacy/export`, `POST/DELETE /privacy/deletion-request`) are **not exposed** in `AccountSettings.jsx`. |

---

### 2.3 Academy Admin & Instructor Portal (`/tenant-admin/*`)

| Frontend Route / Component | Frontend API Call | Backend Endpoint | DB Tables | Status / Gap |
|---|---|---|---|---|
| `/tenant-admin/dashboard` (`TenantDashboard`) | `WorkspaceContext`, `MarketplaceContext`, `LearningContext` | `GET /organizations/{org}/dashboard`, `/rooms`, `/events` | `organizations`, `rooms`, `events`, `bookings` | Hardcoded fallback `events?.length \|\| 2` (line 439); Wesam copy hardcoded in `solo_instructor` mode (lines 325,339); raw `<a href>` reloads. |
| `/tenant-admin/courses` (`CourseWizardPage`) | `MarketplaceContext` → `/organizations/{org}/courses`, `submitCourseForReview` | `GET/POST/PATCH /organizations/{org}/courses`, `POST .../submit-review` (`routes/api.php:304-308`) | `courses` (incl. `completion_policy` JSON) | 7-step wizard wired; duplicate legacy `CourseManagementPage` still exists in `LearningOperations.jsx:45-73`. |
| `/tenant-admin/curriculum` (`CourseCurriculumPage`) | `api.getCourseCurriculum`, `api.createCourseLesson`, `api.updateCourseLesson`, `api.uploadContent` | `GET /courses/{course}/curriculum`, `POST/PATCH/DELETE .../modules`, `POST/PATCH/DELETE .../lessons` (`routes/api.php:309-322`) | `course_modules`, `course_lessons`, `lesson_templates`, `question_bank_categories` | **Gap**: Backend supports Module create/edit/delete & Lesson delete/reorder, **but** frontend only exposes Lesson create & publish (no Module CRUD or drag/reorder!). |
| `/tenant-admin/academy-profile` (`AcademyProfileSettingsPage`) | `MarketplaceContext` → `PUT /organizations/{org}/academy-profile` | `GET/PUT /organizations/{org}/academy-profile` (`routes/api.php:290-291`) | `academy_profiles` | **Bugs**: Preview link points to `/marketplace?academy=...` (line 96); `"Choose Image"` button (line 113) has no handler. |
| `/tenant-admin/instructors` (`InstructorsManagementPage`) | `MarketplaceContext` + `api.getInstructorSlots`, `api.createInstructorSlot` | `/organizations/{org}/instructors`, `/instructor-slots` (`routes/api.php:293-303`) | `instructors`, `instructor_availability_slots` | Wired. |
| `/tenant-admin/batches` (`MarketplaceBatchesPage`) | `MarketplaceContext` | `/organizations/{org}/batches` (`routes/api.php:325-328`) | `course_batches` | Wired; duplicate legacy `BatchManagementPage` in `LearningOperations.jsx:75-84`. |
| `/tenant-admin/bookings` (`BookingsManagementPage`) | `MarketplaceContext` | `/organizations/{org}/bookings/{confirm,reject,cancel}` (`routes/api.php:330-339`) | `bookings`, `course_enrollments` | Wired; duplicate legacy `BookingManagementPage` in `LearningOperations.jsx:86-96`. |
| `/tenant-admin/assignments` (`AssignmentsManagementPage`) | `LearningContext` | `/organizations/{org}/assignments`, `/submissions/{id}/grade` (`routes/api.php:341-348`) | `assignments`, `assignment_submissions` | Wired; lacks unified gradebook view. |
| `/tenant-admin/quizzes` (`QuizzesManagementPage`) | `LearningContext` | `/organizations/{org}/quizzes`, `POST .../bulk-import` (`routes/api.php:350-360`) | `quizzes`, `quiz_questions`, `quiz_attempts` | **Gaps**: Frontend never calls `POST .../bulk-import` on existing quizzes; True/False casing bug (`"True"` vs `"true"`); embeds fake client-side "AI Generator" (`lines 411-603`). |
| `/tenant-admin/attendance` (`AttendanceManagementPage`) | `api.getLearningSessions`, `createLearningSession`, `getSessionAttendance`, `markSessionAttendance`, `lockSessionAttendance`, `generateAttendanceQr`, `getAttendanceHistory` | `/organizations/{org}/sessions/*`, `/attendance/*` (`routes/api.php:396-416`) | `learning_sessions`, `attendance_records`, `attendance_audit_logs`, `attendance_qr_tokens` | Well-wired full-stack flow. |
| `/tenant-admin/guardians` (`GuardianManagementPage`) | `api.getGuardians`, `linkGuardian`, `unlinkGuardian`, `sendGuardianWeeklyReports` | `/organizations/{org}/guardians/*` (`routes/api.php:418-423`) | `guardian_student_links` | Wired; guardian consents registry not surfaced here. |
| `/tenant-admin/reports` (`ReportsExportPage`) | `api.exportBookings`, `api.exportAttendance` | `GET /organizations/{org}/reports/{bookings,attendance}/export` (`routes/api.php:425-428`) | `bookings`, `attendance_records` | Wired for XLSX/CSV. |
| `/tenant-admin/members` (`MembersPage`) | `WorkspaceContext`, `api.inviteMember` | `/organizations/{org}/members`, `/invitations` (`routes/api.php:205-232`) | `organization_memberships`, `invitations` | **Bugs**: Hardcoded fake KPI cards (`1,284`, `342`, `18`, `84%`), fake `"2 hours ago"`, unhooked `MoreVertical` menu. |
| `/tenant-admin/security` (`SecurityPageLive`) | `api.getSecurityEvents`, `getMemberSessions`, `revokeMemberSessions`, `getMemberDevices`, `approve/block/revokeMemberDevice` | `/organizations/{org}/security-events`, `/member-sessions`, `/member-devices` (`routes/api.php:282-302`) | `content_access_logs`, `user_sessions`, `user_devices` | Wired; `"Export CSV"` button (`line 967`) has no handler. |
| `/tenant-admin/subscription` (`SubscriptionPage`) | `api.getPlanUsage` | `GET /organizations/{org}/plan-usage` (`routes/api.php:279`) | `organization_subscriptions`, `plans` | Wired; dead `LegacySubscriptionPage` remains at line 1209. |

---

### 2.4 Platform Super Admin Portal (`/super-admin/*`)

| Frontend Route / Component | Frontend API Call | Backend Endpoint | DB Tables | Status / Gap |
|---|---|---|---|---|
| `/super-admin/dashboard`, `/organizations` | `api.createTenant(form)` (**BROKEN!**) | `POST /api/v1/organizations` (`routes/api.php:123`), `/admin/pilot-academies` (`routes/api.php:484-494`) | `organizations`, `organization_subscriptions` | **Critical Bug**: `SuperAdminApp.jsx:428` calls non-existent `api.createTenant`. Dead `TenantsPage` at lines 143–159. |
| `/super-admin/academies`, `/courses`, `/providers` | `MarketplaceContext`, `api.getProviderApplications` | `/admin/academies`, `/admin/courses`, `/admin/provider-applications` (`routes/api.php:461-482`) | `academy_profiles`, `courses`, `provider_applications` | Backend complete; frontend review flows wired. |
| `/super-admin/pricing` (`Pricing`) | **None (hardcoded array)** | `GET/POST/PATCH /api/v1/admin/pilot-plans` (`routes/api.php:484-487`) | `plans` | **Gap**: Hardcoded `500/1200/2500 EGP` UI with unhooked `Edit` button (`SuperAdminApp.jsx:326-360`). |
| `/super-admin/reconciliation` | Not exposed in sidebar | `GET /api/v1/payments/reconciliation` (`routes/api.php:106`) | `payments`, `payment_refunds`, `bookings`, `invoices` | **Gap**: Backend financial reconciliation exists (`PaymentController.php:241-285`) with an auth defect when `organization_id` is omitted, and has no Super Admin UI page. |

---

## 3. Summary of Unexposed Backend APIs Ready for Frontend Wiring

The Laravel backend already implements these production endpoints that the React frontend has **not** wired yet:
1. `POST /api/v1/video-progress`, `GET /api/v1/video-progress/{contentId}`, `POST /api/v1/video-events` (`VideoProgressController`) — needed for Student Classroom & Wesam reference conversion.
2. `POST/PATCH/DELETE /api/v1/organizations/{org}/courses/{course}/modules/*` & `DELETE .../lessons/{lesson}` (`CourseCurriculumController`) — needed for full Curriculum Builder.
3. `POST /api/v1/organizations/{org}/quizzes/{quiz}/bulk-import` (`QuizController::bulkImportQuestions`) — needed for server-validated CSV/JSON question bank import.
4. `GET /api/v1/privacy/export`, `POST/DELETE /api/v1/privacy/deletion-request` (`PrivacyController`) — needed for Account Settings privacy compliance.
5. `GET/POST /api/v1/guardian-consents/*` (`GuardianConsentController`, once `index()` crash is fixed) — needed for minor student consent workflows.
6. `GET/POST/PATCH /api/v1/admin/pilot-plans` (`AdminPilotAcademyController`) — needed to replace hardcoded Super Admin pricing page.
7. `GET /api/v1/payments/reconciliation`, `POST /api/v1/payments/{id}/refund` (`PaymentController`, once `reconciliation()` auth check is fixed) — needed for Finance & Refund Ops.
