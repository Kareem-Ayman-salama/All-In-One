#!/usr/bin/env bash
# Exercise the actual HTTPS vhost and FPM pool on a disposable Actions runner.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "$DB_DATABASE" == ain_acceptance && "$DB_HOST" == 127.0.0.1 ]]
umask 077
work=$(mktemp -d "$RUNNER_TEMP/ain.XXXXXX")
export AIN_ROOT="$work/ain-staging" AIN_LISTEN=127.0.0.1:18443 AIN_DOMAIN=localhost
export AIN_CERT="$work/stage.crt" AIN_KEY="$work/stage.key" AIN_SOCKET="$work/php.sock"
export AIN_USER="$(id -un)" AIN_NGINX_GROUP="$(id -gn)" AIN_CHILDREN=2 AIN_PHP="$(command -v php)"
mkdir -p "$AIN_ROOT/shared/storage"
ln -s "$GITHUB_WORKSPACE" "$AIN_ROOT/current"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost \
    -addext subjectAltName=DNS:localhost -keyout "$AIN_KEY" -out "$AIN_CERT"
sh ops/staging/render.sh "$work/config"
systemd-analyze verify "$work"/config/*.service
cat > "$work/nginx.conf" <<EOF
pid $work/nginx.pid;
error_log stderr;
events {}
http {
  include /etc/nginx/mime.types;
  access_log off;
  client_body_temp_path $work/client;
  fastcgi_temp_path $work/fastcgi;
  proxy_temp_path $work/proxy;
  scgi_temp_path $work/scgi;
  uwsgi_temp_path $work/uwsgi;
  include $work/config/ain-staging.nginx.conf;
}
EOF
cat > "$work/fpm.conf" <<EOF
[global]
error_log = $work/fpm.log
pid = $work/fpm.pid
include=$work/config/ain-staging.pool.conf
EOF
# Only allow the isolated test settings into the FPM worker.
for key in APP_ENV APP_KEY DB_CONNECTION DB_DATABASE DB_HOST DB_USERNAME DB_PASSWORD CACHE_STORE REDIS_REQUIRED REDIS_CLIENT QUEUE_CONNECTION SESSION_DRIVER; do
    printf 'env[%s] = $%s\n' "$key" "$key" >> "$work/config/ain-staging.pool.conf"
done
php-fpm8.3 -t -y "$work/fpm.conf"
nginx -t -p "$work" -c "$work/nginx.conf"
php-fpm8.3 -y "$work/fpm.conf" -D
nginx -p "$work" -c "$work/nginx.conf"
check() { curl --resolve localhost:18443:127.0.0.1 --cacert "$AIN_CERT" -fsS "https://localhost:18443$1"; }
check /login > "$work/login.html"
grep -q 'id="root"' "$work/login.html"
check /api/v1/health/ready | jq -e '.data.checks.database and .data.checks.redis'
for route in /docs/phase-1-3/FINAL_ACCEPTANCE.md /storage/private /index.php /.env; do
    status=$(curl --resolve localhost:18443:127.0.0.1 --cacert "$AIN_CERT" -sS -o /dev/null -w '%{http_code}' "https://localhost:18443$route")
    test "$status" = 404
done
docker exec database pg_dump -Fc -U "$DB_USERNAME" "$DB_DATABASE" > "$work/check.dump"
docker exec database createdb -U "$DB_USERNAME" ain_restore_check
docker exec -i database pg_restore -U "$DB_USERNAME" -d ain_restore_check --exit-on-error < "$work/check.dump"
docker exec database psql -U "$DB_USERNAME" -d ain_restore_check -Atc 'select count(*) from organizations' | grep -x 4
echo 'HTTPS, FPM, protected paths, Redis, PostgreSQL and restore passed'
