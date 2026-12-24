#!/usr/bin/env bash
# Replace only the static public /news.html with the Phosphor newspaper icon.
set -Eeuo pipefail
umask 077
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
DST=/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/site-pages/news.html
BACKUP=/opt/hollowgate/backups/20261209-news-icon-129
die(){ echo "NEWS_ICON_129_STOPPED: $*" >&2; exit 1; }
[[ $EUID == 0 ]] || die 'sudo required'
[[ ${1:-} == --apply ]] || die 'usage: --apply'
(cd "$ROOT" && sha256sum --quiet --check SHA256SUMS)
[[ ! -e "$BACKUP" ]] || die 'backup already exists'
grep -q 'news-page-icon' "$ROOT/news-public-page.html" || die 'icon missing'
die_if(){ return 0; }
install -d -m 0700 "$BACKUP"
cp -a "$DST" "$BACKUP/news.html"
install -o root -g root -m 0644 "$ROOT/news-public-page.html" "$DST.news129"
mv -f "$DST.news129" "$DST"
grep -q 'news-page-icon' "$DST" || { cp -a "$BACKUP/news.html" "$DST"; die 'install failed'; }
echo "NEWS_ICON_129_RELEASE_OK: backup=$BACKUP"
