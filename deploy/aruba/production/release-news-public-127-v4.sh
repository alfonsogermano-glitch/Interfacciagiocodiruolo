#!/usr/bin/env bash
# Public News page: rebuild the Caddy image with the updated landing page and
# static /news.html. No API, database or frontend bundle changes.
set -Eeuo pipefail
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
BASE=/opt/hollowgate/aruba-source/deploy/aruba
CADDY=$BASE/Caddyfile.auth-trial
SRC=/opt/hollowgate/aruba-source/auth-preview/index.trial.html
NEWS=$BASE/dist/vtt-pilot/site-pages/news.html
C1=$BASE/compose.edge-staging.yaml
C2=$BASE/compose.edge-auth-trial.yaml
IMAGE=hollowgate-staging-edge:news-127
BACKUP=/opt/hollowgate/backups/20261209-news-public-127-v4
die(){ echo "NEWS_PUBLIC_127_V4_STOPPED: $*" >&2; exit 1; }
[[ $EUID == 0 ]] || die 'sudo required'
mode=${1:-}
[[ $mode == --preflight || $mode == --apply ]] || die 'usage: --preflight|--apply'
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
[[ ! -e "$BACKUP" ]] || die 'backup already exists'
grep -q '@publicLegalPages path /privacy /elimina-dati' "$CADDY" || die 'Caddy route changed'
grep -q -i 'news' "$CADDY" && die 'news route already installed'
grep -q 'landing-footer' "$SRC" || die 'landing footer changed'
grep -q -i '/news' "$SRC" && die 'landing link already installed'
[[ -f "$C1" && -f "$C2" ]] || die 'edge compose files missing'
(cd "$ROOT" && test -s news-public-page.html) || die 'news page missing'
echo NEWS_PUBLIC_127_V4_PREFLIGHT_OK
[[ $mode == --apply ]] || exit 0
install -d -m 0700 "$BACKUP"
cp -a "$CADDY" "$BACKUP/Caddyfile";cp -a "$SRC" "$BACKUP/index.trial.html"
OLD_IMAGE=$(docker inspect -f '{{.Config.Image}}' hollowgate-staging-edge-caddy-1)
docker inspect hollowgate-staging-edge-caddy-1 > "$BACKUP/previous-container.json"
rollback(){
 cp -a "$BACKUP/Caddyfile" "$CADDY";cp -a "$BACKUP/index.trial.html" "$SRC"
 docker tag "$OLD_IMAGE" "$IMAGE"
 docker compose --project-directory "$BASE" -p hollowgate-staging-edge -f "$C1" -f "$C2" up -d --no-deps --force-recreate caddy >/dev/null 2>&1 || true
 echo NEWS_PUBLIC_127_V4_ROLLBACK_OK
}
trap 'rc=$?; if ((rc));then rollback || true;fi; exit $rc' EXIT
python3 - "$CADDY" "$SRC" "$ROOT/news-public-page.html" "$NEWS" "$BASE" <<'PY'
import sys
from pathlib import Path
caddy=Path(sys.argv[1]);src=Path(sys.argv[2]);news=Path(sys.argv[3]);dest=Path(sys.argv[4]);base=Path(sys.argv[5])
c=caddy.read_text().replace('@publicLegalPages path /privacy /elimina-dati',
 '@publicLegalPages path /privacy /elimina-dati /news')
caddy.write_text(c)
h=src.read_text();needle='<footer class="landing-footer">'
if needle not in h:raise SystemExit('footer marker missing')
src.write_text(h.replace(needle,'<nav class="links" aria-label="Informazioni"><a href="/news">News e Novità</a></nav>\n '+needle,1))
dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(news.read_bytes())
(base/'Dockerfile.news-127').write_text(
 'FROM caddy:2.10.2-alpine\n'+
 'COPY Caddyfile.auth-trial /etc/caddy/Caddyfile\n'+
 'COPY auth-preview/index.trial.html /srv/auth-preview/index.trial.html\n'+
 'COPY dist/vtt-pilot/site-pages/news.html /srv/vtt-pilot/site-pages/news.html\n')
PY
docker build --pull=false -t "$IMAGE" -f "$BASE/Dockerfile.news-127" "$BASE" > "$BACKUP/build.log" 2>&1
docker compose --project-directory "$BASE" -p hollowgate-staging-edge -f "$C1" -f "$C2" up -d --no-deps --force-recreate caddy > "$BACKUP/recreate.log" 2>&1
echo "NEWS_PUBLIC_127_V4_RELEASE_OK: backup=$BACKUP"
