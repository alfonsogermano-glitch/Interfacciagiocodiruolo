#!/usr/bin/env bash
# SQL 046 + API overlay on release 21. No production fixture writes.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ID=20261127-note-image-actions-services-22
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
DB=hollowgate
OWNER=hollowgate
BACKUP=/opt/hollowgate/backups/$ID
BASE=https://www.hollowgate.quest
CLONE=hg_note_image_actions_22_qa_$$
CANDIDATE=hollowgate-api:note-image-actions-22
BASELINE=hollowgate-api:note-image-actions-22-baseline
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
  log 'ROLLBACK: restoring API 21; SQL 046/data preserved; Note images remain enabled, map image route disabled'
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
 local project working config service file expected relative actual flag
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
 for flag in AUTH_VTT_CAMPAIGN_DOCUMENTS_ENABLED AUTH_VTT_CAMPAIGN_TRASH_EMPTY_ENABLED AUTH_VTT_CAMPAIGN_TRASH_RESTORE_ALL_ENABLED AUTH_VTT_NOTE_IMAGES_ENABLED;do
  [[ $(docker exec "$API" node -p "process.env.$flag") == true ]]||die "expected live flag missing: $flag"
 done
 [[ $(docker exec "$API" node -p 'process.env.AUTH_VTT_NOTE_IMAGE_MAP_ENABLED??"false"') == false ]]||
  die 'map image feature already enabled: inspect release state'
 [[ $(docker exec "$PG" psql -XAt -U "$OWNER" -d "$DB" -c \
  "SELECT to_regprocedure('hollowgate_vtt.save_member_campaign_note_before_images_045(uuid,uuid,uuid,text,jsonb,integer,text)') IS NOT NULL AND to_regprocedure('hollowgate_vtt.collect_expired_note_images()') IS NOT NULL AND to_regprocedure('hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)') IS NOT NULL AND to_regprocedure('hollowgate_vtt.read_member_map_note_image(uuid,uuid,uuid)') IS NULL AND to_regprocedure('hollowgate_vtt.save_owned_campaign_document_before_images_046(uuid,uuid,text,jsonb)') IS NULL AND to_regclass('hollowgate_vtt.note_image_map_links') IS NULL") == t ]]||
  die 'SQL 046 already present or prerequisites missing'
 ready||die 'public API not ready'
 log 'NOTE_IMAGE_ACTIONS_PREFLIGHT_OK: baseline API 21; SQL 045; no production changes'
}
fingerprint(){
 docker exec -i "$PG" psql -XAt -v ON_ERROR_STOP=1 -U "$OWNER" -d "$CLONE" < "$ROOT/note-image-map-fingerprint.sql"
}
main(){
 local mode=${1:-} old_image probe flag
 [[ $EUID == 0 ]]||die 'run with sudo'
 [[ $mode == --preflight || $mode == --rehearse || $mode == --apply ]]||die 'usage: --preflight|--rehearse|--apply'
 exec 9>/run/lock/hollowgate-menu-services.lock
 flock -n 9||die 'another service release is running'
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
 fingerprint > "$BACKUP/clone-before.txt"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$CLONE" < "$ROOT/046_vtt_note_image_map_references.sql"
 fingerprint > "$BACKUP/clone-after-schema.txt"
 cmp -s "$BACKUP/clone-before.txt" "$BACKUP/clone-after-schema.txt"||die 'SQL 046 changed existing rows'
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$CLONE" < "$ROOT/note-images-clone.sql"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$CLONE" < "$ROOT/note-image-map-clone.sql"
 fingerprint > "$BACKUP/clone-after-qa.txt"
 cmp -s "$BACKUP/clone-before.txt" "$BACKUP/clone-after-qa.txt"||die 'clone QA changed existing rows'
 log 'BACKUP_RESTORE_CLONE_OK: SQL 046 + Note/map QA; existing row fingerprints preserved'
 if [[ $mode == --rehearse ]];then
  log "NOTE_IMAGE_ACTIONS_REHEARSAL_OK: backup=$BACKUP; production database/API/frontend unchanged"
  return 0
 fi
 old_image=$(docker inspect -f '{{.Image}}' "$API")
 printf '%s\n' "$old_image" > "$BACKUP/previous-image-id"
 docker image tag "$old_image" "$BASELINE"
 printf 'services:\n  aruba-api:\n    image: %s\n    environment:\n      AUTH_VTT_NOTE_IMAGE_MAP_ENABLED: "false"\n' "$BASELINE" > "$BACKUP/rollback.yaml"
 docker build --build-arg "HG_BASE_IMAGE=$BASELINE" -t "$CANDIDATE" "$ROOT/api-overlay"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U "$OWNER" -d "$DB" < "$ROOT/046_vtt_note_image_map_references.sql"
 printf 'services:\n  aruba-api:\n    image: %s\n    environment:\n      AUTH_VTT_NOTE_IMAGE_MAP_ENABLED: "true"\n' "$CANDIDATE" > "$ROOT/compose.note-image-actions.yaml"
 changed=1
 "${compose[@]}" -f "$ROOT/compose.note-image-actions.yaml" up -d --no-deps --no-build aruba-api
 ready||die 'new API not ready'
 for flag in AUTH_VTT_CAMPAIGN_TRASH_EMPTY_ENABLED AUTH_VTT_CAMPAIGN_TRASH_RESTORE_ALL_ENABLED AUTH_VTT_NOTE_IMAGES_ENABLED AUTH_VTT_NOTE_IMAGE_MAP_ENABLED;do
  [[ $(docker exec "$API" node -p "process.env.$flag") == true ]]||die "feature flag lost: $flag"
 done
 for route in note-images map-note-images;do
  probe=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 \
   "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/$route/00000000-0000-4000-8000-000000000002/content")
  [[ $probe == 401 ]]||die "image content route does not fail closed: $route"
 done
 changed=0
 log "NOTE_IMAGE_ACTIONS_SERVICES_RELEASE_OK: $ID; backup=$BACKUP; no production fixtures; SQL 045 not reapplied"
}
main "$@"
