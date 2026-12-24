#!/usr/bin/env bash
# Native Note images: complete backup + restored-clone rehearsal first.
# No production image is uploaded/deleted and no Note content is rewritten.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ID=20261127-note-images-services-21
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
DB=hollowgate
OWNER=hollowgate
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
CLONE=hg_note_images_21_qa_$$
CANDIDATE=hollowgate-api:note-images-21
BASELINE=hollowgate-api:note-images-21-baseline
changed=0
clone_created=0
compose=()
log(){ printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
die(){ log "STOP: $*" >&2;exit 1; }
ready(){ curl -fsS --retry 8 --retry-delay 1 --retry-connrefused --retry-all-errors --max-time 20 "$BASE/ready" | grep -q '"database":"ready"'; }
finish(){
 local rc=$?
 trap - EXIT
 if (( rc!=0 && changed==1 ));then
  log 'ROLLBACK: restoring API 15; SQL 045 and any image bytes are preserved; new image uploads disabled'
  if "${compose[@]}" -f "$BACKUP/rollback.yaml" up -d --no-deps --no-build aruba-api && ready;then
   log 'API_ROLLBACK_OK'
  else log 'API_ROLLBACK_INCOMPLETE: inspect API immediately';fi
 fi
 if (( clone_created==1 ));then
  docker exec "$PG" dropdb -U "$OWNER" "$CLONE" || log "CLONE_CLEANUP_REQUIRED: $CLONE"
 fi
 exit "$rc"
}
secure_bundle(){
 local p mode
 while IFS= read -r -d '' p;do
  [[ ! -L $p && $(stat -c %u "$p") == 0 ]]||die "unsafe bundle path: $p"
  mode=$(stat -c %a "$p")
  (( (8#$mode & 022)==0 ))||die "writable bundle path: $p"
 done < <(find "$ROOT" -print0)
 (cd "$ROOT"&&sha256sum --quiet -c SHA256SUMS)||die 'bundle checksum mismatch'
}
preflight(){
 local project working config service file expected relative actual
 secure_bundle
 [[ ! -e $BACKUP ]]||die 'backup already exists; do not blindly retry'
 if docker image inspect "$BASELINE" >/dev/null 2>&1 || docker image inspect "$CANDIDATE" >/dev/null 2>&1;then
  die 'release image tag already exists; inspect previous attempt'
 fi
 [[ $(docker inspect -f '{{.State.Running}}' "$API") == true ]]||die 'API is not running'
 [[ $(docker inspect -f '{{.State.Running}}' "$PG") == true ]]||die 'PostgreSQL is not running'
 service=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$API")
 [[ $service == aruba-api ]]||die 'unexpected API service'
 project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$API")
 working=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
 config=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$API")
 [[ -n $project && -d $working && -n $config ]]||die 'missing compose provenance'
 compose=(docker compose --project-directory "$working" -p "$project")
 IFS=',' read -r -a config_files <<<"$config"
 for file in "${config_files[@]}";do
  [[ -f $file ]]||die 'original compose file is missing'
  compose+=(-f "$file")
 done
 while read -r expected relative;do
  [[ $relative =~ ^src/[a-z-]+\.mjs$ ]]||die 'invalid API baseline path'
  actual=$(docker exec "$API" sha256sum "/app/$relative"|cut -d' ' -f1)
  [[ $actual == "$expected" ]]||die "API source differs from reviewed baseline: $relative"
  done < "$ROOT/API-BASELINE.SHA256SUMS"
  for relative in src/note-image-service.mjs src/note-image-raster.mjs;do
   docker exec "$API" test ! -e "/app/$relative"||die "unexpected pre-existing image module: $relative"
  done
  [[ $(docker exec "$API" node -p 'process.env.AUTH_VTT_CAMPAIGN_TRASH_EMPTY_ENABLED') == true ]]||
   die 'expected live trash-empty flag missing'
  [[ $(docker exec "$API" node -p 'process.env.AUTH_VTT_CAMPAIGN_TRASH_RESTORE_ALL_ENABLED') == true ]]||
   die 'expected live trash-restore-all flag missing'
 [[ $(docker exec "$PG" psql -XAt -U "$OWNER" -d "$DB" -c \
  "SELECT to_regprocedure('hollowgate_vtt.upload_member_note_image(uuid,uuid,uuid,text,integer,integer,bytea)') IS NULL AND to_regprocedure('hollowgate_vtt.save_member_campaign_note_before_images_045(uuid,uuid,uuid,text,jsonb,integer,text)') IS NULL AND position('privacy-author-only-043' in pg_get_functiondef('hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)'::regprocedure))>0 AND position('gm-note-show-atomic-044' in pg_get_functiondef('hollowgate_vtt.move_gm_campaign_note_scope(uuid,uuid,uuid,text)'::regprocedure))>0") == t ]]||
  die 'SQL 045 already present or prerequisite 043/044 missing: inspect release state'
 ready||die 'public API not ready'
 log 'NOTE_IMAGES_PREFLIGHT_OK: no production changes; apply requires complete backup/restore-clone rehearsal'
}
main(){
 local mode=${1:-} old_image probe
 [[ $EUID == 0 ]]||die 'run with sudo'
  [[ $mode == --preflight || $mode == --rehearse || $mode == --apply ]]||die 'usage: --preflight|--rehearse|--apply'
 exec 9>/run/lock/hollowgate-menu-services.lock
 flock -n 9||die 'another menu service release is running'
 trap finish EXIT
 trap 'exit 1' HUP INT TERM
  preflight
  [[ $mode != --preflight ]]||return 0
  if [[ $mode == --rehearse ]];then BACKUP="${BACKUP}-rehearsal-$(date -u +%Y%m%dT%H%M%SZ)-$$";fi
  mkdir -m 700 "$BACKUP"
 log 'BACKUP: full database dump, root-only'
 docker exec "$PG" pg_dump -Fc -U "$OWNER" -d "$DB" > "$BACKUP/database.dump"
 [[ -s $BACKUP/database.dump ]]||die 'empty database dump'
 sha256sum "$BACKUP/database.dump" > "$BACKUP/database.dump.sha256"
 docker exec "$PG" createdb -U "$OWNER" -T template0 "$CLONE"
 clone_created=1
 docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U "$OWNER" -d "$CLONE" < "$BACKUP/database.dump"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$CLONE" < "$ROOT/045_vtt_note_images.sql"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$CLONE" < "$ROOT/note-images-clone.sql"
  log 'BACKUP_RESTORE_CLONE_OK: SQL rehearsed; active/foreign/media fingerprints preserved'
  if [[ $mode == --rehearse ]];then
   log "NOTE_IMAGES_REHEARSAL_OK: backup=$BACKUP; production database/API/frontend unchanged"
   return 0
  fi
  old_image=$(docker inspect -f '{{.Image}}' "$API")
  printf '%s\n' "$old_image" > "$BACKUP/previous-image-id"
  docker image tag "$old_image" "$BASELINE"
  printf 'services:\n  aruba-api:\n    image: %s\n    environment:\n      AUTH_VTT_NOTE_IMAGES_ENABLED: "false"\n' "$BASELINE" > "$BACKUP/rollback.yaml"
 docker build --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$CANDIDATE" "$ROOT/api-overlay"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$DB" < "$ROOT/045_vtt_note_images.sql"
  printf 'services:\n  aruba-api:\n    image: %s\n    environment:\n      AUTH_VTT_NOTE_IMAGES_ENABLED: "true"\n' "$CANDIDATE" > "$ROOT/compose.note-images.yaml"
 changed=1
  "${compose[@]}" -f "$ROOT/compose.note-images.yaml" up -d --no-deps --no-build aruba-api
 ready||die 'new API not ready'
 [[ $(docker exec "$API" node -p 'process.env.AUTH_VTT_NOTE_IMAGES_ENABLED') == true ]]||
  die 'Note image capability flag is not active in the new API'
 probe=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 -X POST \
  -H 'Content-Type: application/json' -d '{"mimeType":"image/png","dataBase64":"AA=="}' \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/notes/00000000-0000-4000-8000-000000000002/images")
 [[ $probe == 401 ]]||die 'Note image upload route does not fail closed without authentication'
 probe=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 \
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/note-images/00000000-0000-4000-8000-000000000002/content")
 [[ $probe == 401 ]]||die 'Note image content route does not fail closed without authentication'
 changed=0
 log "NOTE_IMAGES_SERVICES_RELEASE_OK: $ID; backup=$BACKUP; no production image uploaded/deleted; Note contents unchanged"
}
main "$@"
