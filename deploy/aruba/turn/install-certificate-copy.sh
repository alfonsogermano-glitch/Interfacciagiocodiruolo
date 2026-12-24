#!/usr/bin/env bash
# Root-only, idempotent install of a coturn-readable certificate copy and a
# Certbot deploy hook. Does not start coturn, open ports or touch Caddy.
set -Eeuo pipefail
umask 077
(( EUID == 0 )) || { echo 'TURN_CERT_STOP: root required' >&2; exit 1; }
host=turn.hollowgate.quest
source=/etc/letsencrypt/live/$host
target=/opt/hollowgate/config/tls
hook=/etc/letsencrypt/renewal-hooks/deploy/hollowgate-turn-certificate
[[ -r $source/fullchain.pem && -r $source/privkey.pem ]] ||
  { echo 'TURN_CERT_STOP: issued certificate not found' >&2; exit 1; }
[[ ! -L $target ]] || { echo 'TURN_CERT_STOP: target is a symlink' >&2; exit 1; }
install -d -o root -g root -m 700 "$target"
for name in turn-fullchain.pem turn-privkey.pem; do
  [[ ! -L $target/$name ]] || { echo 'TURN_CERT_STOP: existing symlink' >&2; exit 1; }
done
script=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/renew-certificate-copy.sh
[[ -f $script && ! -L $script ]] || { echo 'TURN_CERT_STOP: hook source missing' >&2; exit 1; }
if [[ -e $hook || -L $hook ]]; then
  cmp -s "$script" "$hook" ||
    { echo 'TURN_CERT_STOP: existing hook differs; refusing overwrite' >&2; exit 1; }
fi
install -o root -g root -m 700 "$script" "$hook"
RENEWED_LINEAGE="$source" "$hook"
echo 'TURN_CERT_COPY_OK: renewal hook installed; coturn not started'
