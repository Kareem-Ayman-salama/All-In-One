# Phase 1.2 — Remaining Feature Backlog

Items below are non-blocking improvements, technical debt cleanups, and Phase 2 product enhancements deferred until all Phase 1.2 CI/UAT gates pass.

---

## 1. Technical Debt & Quality Polish (Post-Phase 1.2)
1. **Remove Unused Legacy Component (`EndUserApp.jsx:243-288`)**: Delete dead `ProtectedFiles` function (currently unused because line 100 renders `ProtectedFilesSecure`).
2. **Dark Mode Badge Contrast Polish (`/workspaces`)**: Tune `"Active subscription"` badge on `WorkspaceSelectionPage` in Dark Mode from pale mint background to translucent emerald (`rgba(16,185,129,0.16)`) with crisp high-contrast ink.
3. **Frontend Bundle & CSS Code-Splitting**: Split `vendor-react` (`540.75 kB` raw) via `manualChunks` and modularize `01-Frontend-Web/src/styles.css` (`360.46 kB` raw / 13,710 lines) to speed up 3G/4G mobile first paint.
4. **Full Focus-Trap & Return-Focus on `Modal.jsx`**: Phase 1.2 added `Escape` closing, `aria-labelledby`, and `type="button"`; adding `Tab` focus cycling and restoring focus to the triggering element on close will achieve full ARIA APG Dialog Pattern compliance.
5. **Playwright Full-Stack E2E CI Job**: Add an automated Playwright E2E job in `.github/workflows/ci.yml` targeting a real ephemeral Laravel + PostgreSQL 17 + Redis service container (`VITE_USE_MOCK_API=false`).

---

## 2. Phase 2 Educational Ecosystem Evolution (Blocked Until Phase 1.2 Acceptance = PASS)
- VPS production deployment hardening (Nginx reverse proxy, TLS/Certbot, Redis Horizon workers, automated PostgreSQL backups & restore drills).
- Expanded Parent/Guardian portal notifications (WhatsApp/email absence & assignment alerts).
- Richer instructor analytics (cohort drop-off heatmaps, quiz question difficulty metrics).
- Online payment gateway webhook end-to-end staging certification (Paymob / Fawry / Stripe sandbox).
