# Isolated staging operations

The package is in [ops/staging](../../ops/staging/). No VPS was accessed. Use this only on an authorized staging target. Keep production and all other applications out of scope.

## Preflight and build

1. Inventory existing domains, listeners, service accounts, web roots, enabled sites, FPM pools and socket owners. Record PostgreSQL, Redis, PHP, package manager and init versions, TLS termination, disk space and available memory. Confirm authority over a new hostname and staging-only secrets. Stop on any collision. Never change default sites, global PHP settings or firewall rules owned by another service.
2. Reserve a dedicated absolute directory ending with `/ain-staging` and a non-login service account with a same-name primary group. Use `releases/<sha>`, a `current` symlink, `shared/storage` and a private shared Laravel environment file. Keep releases immutable apart from private Laravel storage and bootstrap cache. Only Nginx needs read access to the web dist. Keep docs, evidence, backups, PHP source and secrets outside the web root.
3. Build a reviewed SHA in a clean builder. In 01-Frontend-Web use pnpm 11.19.0, frozen install, production audit and build with VITE_USE_MOCK_API=false, VITE_SHOW_DEMO_ACCOUNTS=false and VITE_API_BASE_URL set to the exact HTTPS staging origin plus /api/v1. Transfer dist including landing assets. In 02-Backend-API run Composer strict validation, both locked audits and `composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction`, then check platform requirements. Never ship CI credentials, .env.testing, acceptance fixtures or browser traces.
4. Provision a dedicated PostgreSQL 17 database and least-privileged login, separate Redis instance or ACL with unique prefixes, and private storage. Restrict both data services to a local socket, loopback or an approved private network. Disallow public bucket reads and listings. Set strict disk permissions, lifecycle rules and authenticated signed delivery. Verify storage credentials and ClamAV before accepting uploads. Disable public access to management tools and email capture.
5. Start with the backend staging environment example. Set a unique persistent app key, debug off, demo seeding off, exact HTTPS URLs and origins, secure cookies, Redis queue/session/cache, monitored transactional SMTP and sandbox payment keys. Point the release's storage and .env symlinks to staging-only shared resources. Run `php artisan migrate --pretend` against staging after checking the actual connection. Review the backup and rollback first. Apply approved, compatible migrations with `php artisan migrate --force` only on staging. Rebuild config and view caches in the new release. Never run migrate:fresh or the acceptance seeder here.

## Rendering and activation

Export AIN_ROOT, AIN_LISTEN (address and port), AIN_DOMAIN, AIN_CERT (full chain), AIN_KEY (TLS private key path), AIN_SOCKET (unused FPM socket path), AIN_USER, AIN_NGINX_GROUP, AIN_CHILDREN (capacity-tested number of FPM workers) and AIN_PHP (absolute CLI path). Use paths without whitespace. Keep the private key readable only by the TLS service. Render into an unused protected directory.

```sh
sh ops/staging/render.sh "$NEW_CONFIG_DIR"
systemd-analyze verify "$NEW_CONFIG_DIR"/*.service
```

Review all four files. Ensure the FPM user can create the socket, the web group can traverse the socket path and FPM workers can write only the two Laravel runtime directories. Install only the new pool, virtual host and dedicated worker and scheduler units into the corresponding host directories. Validate the full FPM configuration with the installed version's test command and run `nginx -t`. A change window is required for shared service reloads. Activate the release by atomically switching current on the same filesystem. Gracefully reload FPM and Nginx, reload systemd units and start or restart only ain-staging-worker and ain-staging-scheduler. Keep one scheduler. Set queue retry_after higher than the worker timeout and check long jobs explicitly.

## Verification and monitoring

Verify TLS and the staging login, mobile layout, landing assets, `/api/v1/health/ready` database and Redis checks, `/api/v1/health/otp`, an actual transactional email and private upload/download authorization. Check worker retries, failed jobs, scheduled heartbeat, outbox age, HTTP failures, latency, certificate renewal, scanner availability, disk and backup age. Restrict operational logs, redact user data and send alerts to the approved operator. Validate the application behind the selected reverse proxy including trusted forwarding and any external media allowlist. Ensure direct access to storage, configuration files, PHP paths and reports returns 404.

## Recovery

Before each release and on a monitored schedule, take a custom-format pg_dump with an approved secret source, snapshot private files or bucket versions and record the matching release SHA and key version. Encrypt and copy off-host. Store key backups independently. Agree retention, recovery point and recovery time with the owner. Prove recovery periodically into a new empty isolated database with `pg_restore --exit-on-error` and a separate private file prefix. Verify record counts, login, enrollment, object checksums and restricted reads. Disable outbound dispatch during rehearsal.

On failure, quiesce staging writes, pause only its workers and scheduler, switch current back to the recorded compatible release, refresh its caches, reload the pool and restart its units. For incompatible data changes restore to a new database and object prefix and verify them before changing the staging connection. Preserve the failed release and logs for investigation. Never restore over an existing database or use an unreviewed down migration.

## Executed rehearsal

[Actions rehearsal](https://github.com/Kareem-Ayman-salama/All-In-One/actions/runs/51954923503) rendered the templates, checked systemd unit syntax, started isolated Nginx and PHP-FPM, checked a locally trusted test certificate, login HTML, protected paths and Laravel readiness, then performed a PostgreSQL dump and restore to a separate database. Browser tests used separate loopback servers. The rehearsal does not certify host capacity, public certificates, actual systemd activation, remote storage, external mail, off-host backups or a VPS cutover.
