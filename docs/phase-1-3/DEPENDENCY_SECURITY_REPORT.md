# Dependency security and reproducibility

Baseline `63b4980` · Windows checkout and Ubuntu Actions · 26 December 2026

## Frontend

The install root is `01-Frontend-Web`. The repository root does not provide a competing workspace. The import change at `bf3b7e6` removed the pnpm workspace configuration and package manager declaration. The lock still recorded overrides. Restoring the single-package workspace, its five overrides and the esbuild allowance made the original frozen install succeed. The history establishes the file loss. It does not establish which editor performed the export.

The following lock changes address actual audit output. The local high-threshold check identified two high React Router findings and a critical Vite finding. The subsequent full production check also identified a moderate semver finding. The final graph resolves react-router and react-router-dom at 7.18.8, Vite at 6.4.6 and semver 6 at 6.3.2. The production audit reported no known vulnerabilities. The build keeps mock APIs and demo accounts off. CI uses pnpm 11.19.0 with `install --frozen-lockfile` from a clean checkout.

## Laravel

The new locked production audit returned 87 advisory entries across 12 packages, compared with the historical 52 across nine. Counts below are package advisory entries in the initial scan. The filtered Windows evidence retains the original JSON. Version selection used targeted Composer updates with minimal changes and necessary transitive dependencies. The framework stays on major 13.

| Package | Initial entries | Previous | Selected |
| --- | ---: | --- | --- |
| guzzlehttp/guzzle | 6 | 8.2.0 | 8.8.1 |
| laravel/framework | 29 | 13.34.0 | 13.49.0 |
| league/commonmark | 4 | 2.10.3 | 2.11.5 |
| nesbot/carbon | 2 | 3.14.2 | 3.17.0 |
| predis/predis | 6 | 3.5.1 | 3.8.2 |
| symfony/error-handler | 1 | 7.4.20 | 7.4.27 |
| symfony/http-foundation | 13 | 7.4.20 | 7.4.27 |
| symfony/http-kernel | 8 | 7.4.20 | 7.4.27 |
| symfony/mailer | 4 | 7.4.19 | 7.4.27 |
| symfony/mime | 6 | 7.4.19 | 7.4.27 |
| symfony/routing | 6 | 7.4.20 | 7.4.27 |
| vlucas/phpdotenv | 2 | 5.7.0 | 5.8.1 |

Transitive changes include guzzlehttp/promises 3.2.1, guzzlehttp/psr7 3.8.0, laravel/prompts 0.3.29 and symfony/polyfill-time 1.42.0. A repeat scan found PKSA-b3p7-s4gx-q5h5 and PKSA-nd2j-dhbc-377c against Carbon 3.16.1. The follow-up update selected 3.17.0. A separate full audit found PKSA-dsy9-9bhh-pkx6 in development-only laravel/pint 1.29.3. Updating only Pint to 1.33.0 cleared it.

Both `composer audit --locked --no-dev` and `composer audit --locked` returned zero findings in [Actions](https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/51956489173). Strict validation, platform requirements, Pint and the two Laravel suites ran with the patched lock. The audit results apply to those scans and must be refreshed before release.

## Security regressions

- SEC-01 through SEC-04 ran on both database drivers. They cover live class visibility, payment reconciliation authorization and mutation rules, guardian consent tenant scope and separate announcement permissions.
- SEC-05 has two descriptions in the existing reports. The web test checks resettable installation identity and absence of canvas/hardware probes in the installation code. ContentSecurityTest covers signed mobile view sessions, watermarking and private access.
- Assignment list and submission now require active student membership, publication, room membership where scoped and an eligible enrollment for course-specific work. Submission review requires courses.update. The existing lifecycle now asserts unaffiliated denial, member success and peer review denial.
- Pending assurance includes concurrent browser token refresh, real payment settlement, provider-backed private objects and the full consent and publication journeys in the [matrix](FEATURE_ACCEPTANCE_MATRIX.csv).
