#!/usr/bin/env bash
# Root-only, once-only shared secret provisioning. Does not expose credentials,
# start coturn, change the API, or open host ports.
set -Eeuo pipefail
umask 077
(( EUID == 0 )) || { echo 'TURN_SECRET_STOP: root required' >&2; exit 1; }
dir=/opt/hollowgate/config
turn=$dir/turn_shared_secret
api=$dir/turn_api_shared_secret
[[ -d $dir && ! -L $dir ]] || { echo 'TURN_SECRET_STOP: config directory missing' >&2; exit 1; }
[[ ! -e $turn && ! -L $turn && ! -e $api && ! -L $api ]] ||
  { echo 'TURN_SECRET_STOP: existing secret; refusing to overwrite' >&2; exit 1; }
turn_tmp=$(mktemp "$dir/.turn-secret.XXXXXXXX")
api_tmp=$(mktemp "$dir/.turn-api-secret.XXXXXXXX")
trap 'rm -f -- "$turn_tmp" "$api_tmp"' EXIT
openssl rand -hex 32 > "$turn_tmp"
cp -- "$turn_tmp" "$api_tmp"
chown 65534:65534 "$turn_tmp"
chown 1001:1001 "$api_tmp"
chmod 600 "$turn_tmp" "$api_tmp"
cmp -s "$turn_tmp" "$api_tmp" ||
  { echo 'TURN_SECRET_STOP: generated copies differ' >&2; exit 1; }
mv -n -- "$turn_tmp" "$turn"
mv -n -- "$api_tmp" "$api"
echo 'TURN_SECRET_PREPARED: two private copies; no contents printed'
