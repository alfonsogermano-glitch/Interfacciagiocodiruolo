#!/usr/bin/env bash
# Restore the missing VTT JS asset after the Caddy image rebuild and refresh
# the Caddy image with the complete dist directory. No API/database changes.
set -Eeuo pipefail
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
BASE=/opt/hollowgate/aruba-source/deploy/aruba
DIST=$BASE/dist/vtt-pilot
CADDY=$BASE/Caddyfile.auth-trial
C1=$BASE/compose.edge-staging.yaml
C2=$BASE/compose.edge-auth-trial.yaml
SRC=/opt/hollowgate/aruba-source/apps/aruba-auth-web/index.trial.html
IMAGE=hollowgate-staging-edge:restore-vtt-130
BACKUP=/opt/hollowgate/backups/20261209-restore-vtt-130
die(){ echo "RESTORE_VTT_130_STOPPED: $*" >&2; exit 1; }
[[ $EUID == 0 ]] || die 'sudo required'
[[ ${1:-} == --apply ]] || die 'usage: --apply'
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
[[ ! -e "$BACKUP" ]] || die 'backup already exists'
[[ -s "$ROOT/index-CdCblMBq.js" ]] || die 'asset missing in bundle'
grep -q 'index-CdCblMBq.js' "$DIST/index.html" || die 'index asset name changed'
install -d -m 0700 "$BACKUP"
OLD_IMAGE=$(docker inspect -f '{{.Config.Image}}' hollowgate-staging-edge-caddy-1)
docker tag "$OLD_IMAGE" hollowgate-staging-edge:restore-vtt-130-base
rollback(){
 docker tag hollowgate-staging-edge:restore-vtt-130-base hollowgate-staging-edge:restore-vtt-130
 docker compose --project-directory "$BASE" -p hollowgate-staging-edge -f "$C1" -f "$C2" up -d --no-deps --force-recreate caddy >/dev/null 2>&1 || true
 echo RESTORE_VTT_130_ROLLBACK_OK
}
trap 'rc=$?; if ((rc));then rollback || true;fi; exit $rc' EXIT
install -o root -g root -m 0644 "$ROOT/index-CdCblMBq.js" "$DIST/assets/index-CdCblMBq.js.new130"
mv -f "$DIST/assets/index-CdCblMBq.js.new130" "$DIST/assets/index-CdCblMBq.js"
cat > "$BASE/Dockerfile.restore-vtt-130" <<'EOF'
FROM caddy:2.10.2-alpine
COPY Caddyfile.auth-trial /etc/caddy/Caddyfile
COPY index.trial.html /srv/auth-preview/index.trial.html
COPY dist/vtt-pilot /srv/vtt-pilot
EOF
cp -a "$SRC" "$BASE/index.trial.html"
docker build --pull=false -t "$IMAGE" -f "$BASE/Dockerfile.restore-vtt-130" "$BASE" > "$BACKUP/build.log" 2>&1
docker compose --project-directory "$BASE" -p hollowgate-staging-edge -f "$C1" -f "$C2" up -d --no-deps --force-recreate caddy > "$BACKUP/recreate.log" 2>&1
echo "RESTORE_VTT_130_RELEASE_OK: backup=$BACKUP"
