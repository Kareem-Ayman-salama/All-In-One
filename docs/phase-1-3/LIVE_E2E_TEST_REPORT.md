# Live full-stack evidence

[Candidate 880b0d6](https://github.com/Kareem-Ayman-salama/All-In-One/commit/880b0d62725e3fe5639fffa9afcdef41556476f5) passed [88 named browser steps, the staging rehearsal and the PostgreSQL assertions](https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/52075981896/job/161021362214). These are steps of larger journeys. A navigation pass proves access and rendering, not completion of every control on the screen.

## Method

The [live workflow](../../.github/workflows/live.yml) creates an isolated disposable database with two academies, a corporate workspace and a solo instructor's Wesam workspace. The fixture requires the acceptance environment, empty loopback PostgreSQL and a generated temporary password. Platform roles and starter content are provisioned before the browser run. User actions then originate in [Playwright](../../01-Frontend-Web/scripts/live-acceptance.mjs) through real forms and controls. Mailpit supplies delivered verification codes. The application backend serves the data. [Read-only SQL](../../ops/staging/verify-writes.sql) checks final business records. No external meeting was joined.

## Observed results

| Journey | Evidence |
| --- | --- |
| Super Admin | MFA, academy creation with pro plan, reload, subscriptions, approval queues and activity views. |
| Academy owner | Profile, invitation, course draft, room, guardian link, cohort and reports. SQL distinguishes the director onboarding invitation from instructor and employee invitations. |
| Academy admin, staff and second owner | Member and room navigation with independent sign-ins. The second room list did not show the other test workspaces' data. |
| Instructor | Scheduled a custom-link class, authored homework and a multiple-choice assessment, reviewed submissions and graded the learner 93/100. |
| Student | Submitted work and received a server-calculated 100% on the quiz. Reload preserved the result. A later sign-in showed the homework grade. A separate newly registered learner verified by email and booked the free course. |
| Guardian | Linked by authorized owner. Guardian portal showed the assigned learner, homework grade and quiz performance. No separate OTP consent lifecycle was proven. |
| Corporate team | Created a room, sent an employee invitation, assigned a task to an existing employee, verified the assignee after reload and read the announcement from the employee account. |
| Wesam Grammar Academy | Public academy and free booking, independent instructor course draft, existing curriculum, new published written lesson and reports page. Public practice feedback persisted across reload without a grade POST. The official assessment test used the other academy. |

## Evidence boundary

Tests captured API methods, paths and status, page errors, overflow, selected reload and reauthentication outcomes. The mobile smoke suite separately checked responsive views and keyboard interaction. Real-browser evidence does not establish every requested viewport, human usability or feature combination. See [coverage](FEATURE_ACCEPTANCE_MATRIX.csv).

Windows snapshots in the private bundle include 89 images and 16 Playwright archives across several runs. The local 27b719d session was interrupted after the learner signed back in. Its earlier failures and the local serial database retries remain visible. The [subsequent hosted attempt](https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/51957222118) passed the browser steps but expected only two invitations. A local database check confirmed that creating the academy generates an additional director invitation. The candidate checks all three types and both groups of persisted writes. Hosted screenshots and traces were deliberately kept off public artifacts. Do not share local traces containing synthetic session state.
