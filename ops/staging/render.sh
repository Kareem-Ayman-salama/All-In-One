#!/bin/sh
set -eu
umask 077
out=${1:?Provide an unused output directory}
here=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
for key in AIN_ROOT AIN_LISTEN AIN_DOMAIN AIN_CERT AIN_KEY AIN_SOCKET AIN_USER AIN_NGINX_GROUP AIN_CHILDREN AIN_PHP; do
    value=$(printenv "$key") || { echo "Missing $key" >&2; exit 1; }
    case "$value" in ''|*[!a-zA-Z0-9_./:-]*) echo "Invalid $key" >&2; exit 1;; esac
done
case "$AIN_ROOT" in /*/ain-staging) ;; *) echo "Use a dedicated absolute ain-staging directory" >&2; exit 1;; esac
case "$AIN_CHILDREN" in *[!0-9]*|0) exit 1;; esac
mkdir "$out"
export AIN_ROLE AIN_COMMAND
render() {
    envsubst '$AIN_ROOT $AIN_LISTEN $AIN_DOMAIN $AIN_CERT $AIN_KEY $AIN_SOCKET $AIN_USER $AIN_NGINX_GROUP $AIN_CHILDREN $AIN_PHP $AIN_ROLE $AIN_COMMAND' < "$here/$1.in" > "$out/$2"
}
render nginx.conf ain-staging.nginx.conf
render pool.conf ain-staging.pool.conf
AIN_ROLE=worker
AIN_COMMAND="queue:work redis --queue=high,notifications,outbox,malware,default --sleep=2 --tries=3 --timeout=90 --max-time=3600"
render process.service ain-staging-worker.service
AIN_ROLE=scheduler
AIN_COMMAND="schedule:work"
render process.service ain-staging-scheduler.service
