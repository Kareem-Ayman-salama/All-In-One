# Phase 1.3 defect register

Release remains blocked. The [matrix](FEATURE_ACCEPTANCE_MATRIX.csv) separates test gaps from confirmed defects. The following items require explicit follow-up.

| State | ID | Impact | Remaining work |
| --- | --- | --- | --- |
| OPEN | P13-01 | Guardian linking and academic views do not establish separate consent. | Verify the consent request, OTP, expiry and revocation from the portal. Record the authorized policy before accepting the flow. |
| OPEN | P13-02 | Curriculum authoring starts with existing modules. The exercise used a Wesam module. | Demonstrate module creation on a blank course, upload approved private media and verify learner access. |
| OPEN | P13-03 | Local OTP readiness returns 503 with unauthenticated loopback Mailpit. | Configure staging SMTP and sender verification. Keep the readiness check strict. |
| OPEN | P13-04 | Rapid logout during workspace hydration produced requests with revoked credentials. | The refresh guard rejects stale retries. Reproduce cancellation under latency and multiple tabs before sign-off. |
| OPEN | P13-05 | A private classroom playback and certificate journey has no full browser evidence. | Provide an eligible published course with playable resources and complete the student journey. |

## Fixed and retested

| Defect | Change | Verification |
| --- | --- | --- |
| Frozen install mismatch and advisory drift | Restored workspace settings and selectively updated locks. | Clean installs and security audits |
| Suppressed file-read warnings surfaced as Laravel test warnings | Added a testing-only environment marker. | Detailed suites on SQLite and PostgreSQL |
| Protected reads attempted for roles without an enabled module or permission | Gate reads on both requirements. | Node checks and live role navigation |
| Profile values displayed before requests finished | Show loading and error states before rendering fields. | Save and reload |
| Invitations disappeared after refresh | Return organization and role in invitation responses. | WorkspaceOperationsTest and browser reload |
| Solo teacher reports missing and scheduling and tasks shown as locked | Correct plan module mapping and permission-filtered navigation. | Reports, meeting and corporate tasks |
| Tasks lost the assigned employee | Select an active member and persist the user ID. | Assignee survives reload |
| Instructor could see an empty submissions list despite student work | Request submissions for the selected assignment and normalize scores. | Student, instructor and student again |
| Student assignment reads and submission lacked enrollment boundaries | Enforce active membership and scoped access. Restrict group submission review to teaching permissions. | Two database suites and academic browser workflows |
| Quiz result lost after reload | Use learner attempts and best score for the active organization. | Server result and persisted grade in the browser |
| Guardian picker could send membership ID | Prefer nested user ID for the linked learner. | Authorized linking and grade view |
| Mobile generator incompatible with Dart syntax | Update generators and lock. Await asynchronous authentication calls inside error handlers. | Code generation, analysis and tests |

The initial Windows suites competed over fake local files and compiled Blade views when run simultaneously. Separate retries of the affected classes passed on both databases. Keep the original failure evidence. Earlier Playwright attempts also caught a second device approval denial and a grading modal blocking logout. Reuse the same approved browser, close the modal with Escape and finish reading the workspace before a second sign-out.
