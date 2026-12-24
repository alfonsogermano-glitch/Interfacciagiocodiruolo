#!/usr/bin/env bash
# Certbot deploy hook: only the exact TURN lineage, no public gateway changes.
set -Eeuo pipefail
umask 077
[[ ${RENEWED_LINEAGE:-} == /etc/letsencrypt/live/turn.hollowgate.quest ]] || exit 0
(( EUID == 0 )) || exit 1
source=$RENEWED_LINEAGE
target=/opt/hollowgate/config/tls
[[ -d $target && ! -L $target ]] || exit 1
openssl x509 -in "$source/fullchain.pem" -noout -checkhost turn.hollowgate.quest |
  grep -q 'does match certificate'
openssl x509 -in "$source/fullchain.pem" -noout -checkend 604800 >/dev/null
cert_public=$(openssl x509 -in "$source/fullchain.pem" -pubkey -noout)
key_public=$(openssl pkey -in "$source/privkey.pem" -pubout)
[[ $cert_public == "$key_public" ]] || exit 1
unset cert_public key_public
for name in turn-fullchain.pem turn-privkey.pem; do
  [[ ! -L $target/$name ]] || exit 1
done
cert_tmp=$(mktemp "$target/.turn-fullchain.XXXXXXXX")
key_tmp=$(mktemp "$target/.turn-privkey.XXXXXXXX")
trap 'rm -f -- "$cert_tmp" "$key_tmp"' EXIT
cat "$source/fullchain.pem" > "$cert_tmp"
cat "$source/privkey.pem" > "$key_tmp"
chown 65534:65534 "$cert_tmp" "$key_tmp"
chmod 600 "$cert_tmp" "$key_tmp"
mv -f -- "$cert_tmp" "$target/turn-fullchain.pem"
mv -f -- "$key_tmp" "$target/turn-privkey.pem"
# Restart only the dedicated, explicitly identified coturn container, if
# present and running; no other Docker service (especially public Caddy).
name=hollowgate-turn-staging-hollowgate-turn-staging-1
if docker container inspect "$name" >/dev/null 2>&1; then
  project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$name")
  service=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$name")
  [[ $project == hollowgate-turn-staging && $service == hollowgate-turn-staging ]] || exit 1
  if [[ $(docker inspect -f '{{.State.Running}}' "$name") == true ]]; then
    docker restart "$name" >/dev/null
  fi
fi
echo 'TURN_CERT_COPY_UPDATED'
