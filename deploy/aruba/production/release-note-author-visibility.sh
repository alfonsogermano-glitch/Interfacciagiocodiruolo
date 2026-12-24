#!/usr/bin/env bash
# Routine-only authorization correction. No existing content is rewritten.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ID=20261126-note-author-visibility-17
BACKUP=/opt/hollowgate/backups/$ID
PG=hollowgate-postgres-1
API=hollowgate-production-private-aruba-api-1
DB=hollowgate
CLONE=hg_note_author_17_qa_$$
clone_created=0
log(){ printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
die(){ log "STOP: $*" >&2;exit 1; }
finish(){
 local rc=$?
 trap - EXIT
 if ((clone_created));then
  docker exec "$PG" dropdb -U hollowgate "$CLONE" || log "CLONE_CLEANUP_REQUIRED: $CLONE"
 fi
 if ((rc!=0));then log 'Do not retry blindly. Any installed SQL restriction remains in force; inspect logs.';fi
 exit "$rc"
}
main(){
 local mode=${1:-} p permissions expected relative actual
 [[ $EUID == 0 ]]||die 'run with sudo'
 [[ $mode == --preflight || $mode == --apply ]]||die 'usage: --preflight|--apply'
 exec 9>/run/lock/hollowgate-menu-services.lock
 flock -n 9||die 'another menu service release is running'
 trap finish EXIT
 trap 'exit 1' HUP INT TERM
 while IFS= read -r -d '' p;do
  [[ ! -L $p && $(stat -c %u "$p") == 0 ]]||die "unsafe bundle path: $p"
  permissions=$(stat -c %a "$p")
  (( (8#$permissions & 022)==0 ))||die "writable bundle path: $p"
 done < <(find "$ROOT" -print0)
 (cd "$ROOT"&&sha256sum --quiet -c SHA256SUMS)||die 'bundle checksum mismatch'
 [[ ! -e $BACKUP ]]||die 'backup already exists; do not blindly retry'
 while read -r expected relative;do
  [[ $relative =~ ^src/[a-z-]+\.mjs$ ]]||die 'invalid baseline path'
  actual=$(docker exec "$API" sha256sum "/app/$relative"|cut -d' ' -f1)
  [[ $actual == "$expected" ]]||die "API differs from release 15: $relative"
 done < "$ROOT/API-BASELINE.SHA256SUMS"
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$DB" -c \
  "SELECT to_regprocedure('hollowgate_vtt.restore_all_owned_campaign_trash(uuid,uuid)') IS NOT NULL AND position('privacy-author-only-043' in pg_get_functiondef('hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)'::regprocedure))=0") == t ]]||
  die 'SQL 042 prerequisite missing or SQL 043 already present'
 curl -fsS --max-time 20 https://www.hollowgate.quest/ready | grep -q '"database":"ready"'||die 'API not ready'
 log 'NOTE_AUTHOR_PREFLIGHT_OK: no production changes'
 [[ $mode == --apply ]]||return 0
 mkdir -m 700 "$BACKUP"
 docker exec "$PG" pg_dump -Fc -U hollowgate -d "$DB" > "$BACKUP/database.dump"
 [[ -s $BACKUP/database.dump ]]||die 'empty database dump'
 sha256sum "$BACKUP/database.dump" > "$BACKUP/database.dump.sha256"
 # Record exact original routines for operator diagnosis, not automatic
 # rollback: silently reverting this fix would reopen the privacy defect.
 docker exec "$PG" psql -XAt -U hollowgate -d "$DB" -c \
  "SELECT pg_get_functiondef(oid)||';' FROM pg_proc WHERE oid IN('hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)'::regprocedure,'hollowgate_vtt.move_gm_campaign_note_scope(uuid,uuid,uuid,text)'::regprocedure)" \
  > "$BACKUP/previous-routines.sql"
 docker exec "$PG" createdb -U hollowgate -T template0 "$CLONE"
 clone_created=1
 docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$CLONE" < "$BACKUP/database.dump"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" < "$ROOT/043_vtt_note_author_visibility.sql"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" < "$ROOT/note-author-visibility-clone.sql"
 log 'BACKUP_RESTORE_CLONE_OK: author-only privacy; GM content edits preserved; QA rolled back'
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$DB" < "$ROOT/043_vtt_note_author_visibility.sql"
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$DB" -c \
  "SELECT bool_and(position('privacy-author-only-043' in pg_get_functiondef(oid))>0) FROM pg_proc WHERE oid IN('hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)'::regprocedure,'hollowgate_vtt.move_gm_campaign_note_scope(uuid,uuid,uuid,text)'::regprocedure)") == t ]]||die 'SQL 043 verification failed'
 curl -fsS --max-time 20 https://www.hollowgate.quest/ready | grep -q '"database":"ready"'||die 'API not ready after SQL'
 log "NOTE_AUTHOR_SQL_RELEASE_OK: $ID; backup=$BACKUP; no production Note rewritten"
}
main "$@"
