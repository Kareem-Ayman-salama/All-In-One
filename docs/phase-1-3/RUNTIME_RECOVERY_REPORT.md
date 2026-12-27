# Runtime recovery

Started from main at `63b4980dd59522a192ef01ec0c1d884f15e3a9b7`. Work stayed on `fix/phase-1-3-runtime-and-live-acceptance`. No production changes were made. See the [dependency report](DEPENDENCY_SECURITY_REPORT.md) for package selection and the [live evidence](LIVE_E2E_TEST_REPORT.md) for role coverage.

## Backend warning investigation

[Diagnostic run](https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/51940039487/job/160588286607) reproduced the standard suite's 181 warnings. The warning pointed to vlucas/phpdotenv/src/Store/File/Reader.php line 73. It attempted to read the missing 02-Backend-API/.env during application boot. Laravel's test output reported warnings even when the command returned zero. PHPUnit already supplies the test key and database drivers. The new tracked .env.testing contains only the testing environment marker. Empty runtime directories are now preserved in Git.

CI requests detailed warnings, fails on PHPUnit warnings and checks the rendered summary as well. No PHP reporting levels were changed. [First clean run](https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/51940398229) and the [updated candidate](https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/52075981898) both ran the entire standard and PostgreSQL feature suites. The candidate executed 184 tests with 1,332 assertions and 178 with 1,321 assertions. The feature tests overlap. On Windows, simultaneous runs shared compiled views and fake disks. Rerunning AuthApiTest and ContentSecurityTest separately passed 23 tests and 147 assertions per driver.

## Stack and mobile

Local loopback and disposable Linux runs used a production React bundle, Laravel 13, PostgreSQL 17, Redis, queue and scheduler processes, Mailpit and Laravel's private local disk. Ready checks reported working database and Redis. Local worker logs show outbox and invitation delivery. OTP codes arrived in Mailpit. The separate OTP readiness check returned 503 because the local capture transport does not satisfy the service's deployment criteria. Payments were unconfigured. No external delivery or object provider was claimed.

Flutter package generation failed with the previous generator stack on local Dart 3.13.5. Updated the generator constraints and lock, and awaited authentication calls inside error handling. The [mobile workflow](https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/52075981953) ran Flutter 3.44.8 package resolution, formatting, generation, analysis and 12 tests. The requested legacy delete-conflicting-outputs flag is reported as ignored by build_runner. The local generator also reported analyzer language 3.12 versus SDK 3.13. The local Dart probe decoded actual health and free course responses. It did not exercise an emulator or device.

## Private results

The offline dashboard uses extracted job logs and a ci.json manifest identifying the SHA, environment, job IDs, run IDs and conclusions. From the checkout run `node ops/acceptance/report.mjs <private-results-directory>` against the supplied evidence bundle. Retain the local subdirectory beside the logs. The generator rejects output inside the checkout. Never publish browser archives, local credentials or invitation URLs. The private bundle includes earlier failures and independent captures outside the candidate totals.
