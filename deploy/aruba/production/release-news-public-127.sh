#!/usr/bin/env bash
# Public, static News page: Caddy route + landing link + HTML file.
# No API, database or frontend bundle changes.
set -Eeuo pipefail
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
CADDY=/opt/hollowgate/aruba-source/deploy/aruba/Caddyfile.auth-trial
AUTH=hollowgate-auth-staging-aruba-auth-staging-1
EDGE=hollowgate-staging-edge-caddy-1
LANDING=/srv/auth-preview/index.trial.html
NEWS=/srv/vtt-pilot/site-pages/news.html
BACKUP=/opt/hollowgate/backups/20261209-news-public-127
die(){ echo "NEWS_PUBLIC_127_STOPPED: $*" >&2; exit 1; }
[[ $EUID == 0 ]] || die 'sudo required'
mode=${1:-}
[[ $mode == --preflight || $mode == --apply ]] || die 'usage: --preflight|--apply'
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
[[ ! -e "$BACKUP" ]] || die 'backup already exists'
grep -q '@publicLegalPages path /privacy /elimina-dati' "$CADDY" || die 'Caddy legal route changed'
grep -q -i 'news' "$CADDY" && die 'news route already installed'
docker exec "$AUTH" test -f "$LANDING" || die 'landing file missing'
docker exec "$AUTH" grep -q 'landing-footer' "$LANDING" || die 'landing footer changed'
docker exec "$AUTH" grep -q -i '/news' "$LANDING" && die 'landing news link already installed'
(cd "$ROOT" && test -s news-public-page.html) || die 'news page missing'
echo NEWS_PUBLIC_127_PREFLIGHT_OK
[[ $mode == --apply ]] || exit 0
install -d -m 0700 "$BACKUP"
cp -a "$CADDY" "$BACKUP/Caddyfile"
docker exec "$AUTH" cat "$LANDING" > "$BACKUP/index.trial.html"
rollback(){
 cp -a "$BACKUP/Caddyfile" "$CADDY"
 docker exec -i "$AUTH" tee "$LANDING" >/dev/null < "$BACKUP/index.trial.html"
 docker exec "$EDGE" sh -c 'rm -f /srv/vtt-pilot/site-pages/news.html' >/dev/null 2>&1 || true
 docker exec "$EDGE" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || true
 echo 'NEWS_PUBLIC_127_ROLLBACK_OK'
}
trap 'rc=$?; if ((rc));then rollback || true;fi; exit $rc' EXIT
python3 - "$CADDY" <<'PY'
import sys
from pathlib import Path
p=Path(sys.argv[1]);c=p.read_text()
c=c.replace('@publicLegalPages path /privacy /elimina-dati',
 '@publicLegalPages path /privacy /elimina-dati /news')
p.write_text(c)
PY
docker exec -i "$AUTH" python3 - "$LANDING" <<'PY'
import sys
from pathlib import Path
p=Path(sys.argv[1]);h=p.read_text()
needle='<footer class="landing-footer">'
if needle not in h: raise SystemExit('footer marker missing')
h=h.replace(needle,'<nav class="links" aria-label="Informazioni"><a href="/news">News e Novità</a></nav>\n '+needle,1)
p.write_text(h)
PY
docker exec -i "$EDGE" tee "$NEWS" >/dev/null < "$ROOT/news-public-page.html"
docker exec "$EDGE" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
docker exec "$EDGE" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
echo "NEWS_PUBLIC_127_RELEASE_OK: backup=$BACKUP"
