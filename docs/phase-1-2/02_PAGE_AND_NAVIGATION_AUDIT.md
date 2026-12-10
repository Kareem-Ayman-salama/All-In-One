# Phase 1.2 — Page and Navigation Audit

## 1. Public & Unauthenticated Routes

| Route | Component / Target | RTL/LTR | Overflow (8 Viewports) | Findings |
|---|---|---|---|---|
| `/` | Static `/landing/index.html` (served via Vite public/nginx) | RTL (`ar`) | 0px | Clean mobile & desktop rendering; CTA routes to `/courses`, `/login`, `/register-company`. |
| `/courses` | `CoursesMarketplacePage` | RTL & LTR | 0px across all 8 (`360`–`1920`) | Filters, category chips, sorting, and search work cleanly; zero broken images. |
| `/academies` | `AcademiesPage` | RTL & LTR | 0px | Verified in EN Dark Mode (`1280x720`). |
| `/courses/:slug` | `CourseDetailsPage` | RTL & LTR | 0px | Preserves sanitized WhatsApp contact check (`sanitizeWhatsAppPhone`). |
| `/courses/nahw-from-foundations-to-mastery/journey` | `WesamNahwJourneyPage` | RTL (`ar`) | 0px (`360x800`) | Clearly labeled public demo trial banner (`DemoNotice`); local progress storage clearly distinguished from enrolled account persistence. |
| `/sell-courses` | `CourseSellerPage` | RTL & LTR | 0px | Links to `/register-company?type=independent_instructor` and `?type=academy`. |
| `/login` | `LoginPage` | RTL & LTR | 0px (`390x844`) | Demo account accordion strictly gated behind `import.meta.env.DEV && VITE_SHOW_DEMO_ACCOUNTS === "true"`. |
| `/create-account` | `CreateAccountPage` | RTL & LTR | 0px (`768x1024`) | Clean validation and password requirements. |
| `/privacy`, `/terms`, `/support` | `LegalPage` | RTL & LTR | 0px | **Fixed (`BUG-1206`)**: `AppLayout` footer changed from full-reload `<a href>` to SPA `<NavLink to>`. |

---

## 2. Authenticated Navigation & Guard Audit

### A. Super Admin (`/super-admin/:page`)
- **Sidebar Items (`14`)**: Dashboard, Organizations, Academy approvals, Instructor applications, Course approvals, Categories, Revenue, Subscriptions, Promotions & Discounts, Plans & pricing, Support, Notifications, Activity log, Settings.
- **Upgrade CTA**: Correctly hidden via `shouldShowUpgradeCta(user)`.
- **Invalid Sub-routes**: Redirect cleanly to `/super-admin/dashboard`.

### B. Tenant Admin (`/tenant-admin/:page`) — Academy vs. Corporate vs. Solo Instructor
- **Defect Found & Fixed (`BUG-1209`)**:
  - **Before**: Corporate tenant (`TechCorp Egypt`, `type: "company"`) displayed `21` sidebar items including `Programs & courses`, `Course content`, `Assignments`, `Quizzes & Assessments`, `Certificates`, `Instructors`, `Guardians`, `Booking requests`, `CRM & Student Leads`, `Attendance & Check-in`, and `Academy Profile`.
  - **After**: `isTenantNavItemVisible(item.id, { isCompany, soloInstructor })` filters Corporate tenants to `10` active workspace items (up to `18` based on permissions) and remaps `Content library` under the `OPERATIONS` group so no `EDUCATION` section heading leaks into corporate workspaces.
  - **Academy & Solo Instructor Preservation**: Educational academies retain all academic/marketplace items; solo instructors retain their curated 17-item set.

### C. End User (`/end-user/:page`) — Student & Guardian
- **Primary Sidebar (`11` items for Student)**: Home, Programs & courses, Rooms, Assignments, Quizzes & Assessments, Attendance & Check-in, Certificates, Calendar, Invoices & Revenue, Internal chat, Settings.
- **Secondary Accessible Routes**: Protected Files (`/end-user/files`), Notifications (`/end-user/notifications`), Book a teacher (`/end-user/bookings`), Live Meetings (`/end-user/meetings`), Announcements, Tasks.
- **Guardian Route**: `/end-user/guardianAttendance` gated strictly to `roles: ["guardian", "parent"]`.

### D. Dead Link & Fallback Elimination (`BUG-1206`)
- Verified `0` `a[href="#"]` links across all audited pages.
- Removed `#` fallbacks in `AppLayout.jsx` for the sidebar Upgrade button and Account Menu Settings link (they render only when a valid path exists for the user's visible navigation).
