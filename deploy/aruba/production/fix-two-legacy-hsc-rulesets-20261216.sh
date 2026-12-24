#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
PG=hollowgate-postgres-1
SQL=/home/hgadmin/fix-two-legacy-hsc-rulesets-20261216.sql
BACKUP=/opt/hollowgate/backups/20261216-two-legacy-hsc-rulesets
[[ -f $SQL && ! -e $BACKUP ]] || { echo 'SQL missing or backup already exists' >&2; exit 1; }
install -d -m 0700 "$BACKUP"
docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c \
  "SELECT row_to_json(d)::text FROM hollowgate_vtt.character_drafts d WHERE id IN
   ('ea4ebf78-8ab6-4e92-a533-616aa28b9039','f1792b8e-8265-4756-8436-698e36fdea8e') ORDER BY id" \
  > "$BACKUP/rows-before.jsonl"
[[ $(wc -l < "$BACKUP/rows-before.jsonl") == 2 ]] || { echo 'Expected exactly two backup rows' >&2; exit 1; }
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$SQL"
docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c \
  "SELECT count(*) FROM hollowgate_vtt.character_drafts WHERE id IN
   ('ea4ebf78-8ab6-4e92-a533-616aa28b9039','f1792b8e-8265-4756-8436-698e36fdea8e')
   AND ruleset='hsc' AND revision=3" | grep -qx 2
echo "LEGACY_HSC_RULESET_FIX_OK backup=$BACKUP"
