#!/usr/bin/env bash
# Clone-only rehearsal for permanent campaign deletion. Never touches live rows.
set -Eeuo pipefail
umask 077
export LC_ALL=C
[[ $EUID == 0 ]] || { echo 'sudo required' >&2;exit 1; }
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
PG=hollowgate-postgres-1
DB="hg_campaign_delete_qa_$$"
cleanup(){ docker exec "$PG" dropdb -U hollowgate "$DB" >/dev/null 2>&1 || true; }
created=0
finish(){ if ((created));then cleanup;fi; }
trap finish EXIT
docker inspect "$PG" >/dev/null || { echo 'Postgres container missing' >&2;exit 1; }
API_IMAGE=$(docker inspect -f '{{.Config.Image}}' hollowgate-production-private-aruba-api-1)
[[ $API_IMAGE == hollowgate-api:multiple-claims-46 ]] || { echo "Unexpected API image: $API_IMAGE" >&2;exit 1; }
LIVE=$(curl -fsS --max-time 20 https://www.hollowgate.quest/vtt/ | sha256sum | cut -d' ' -f1)
[[ $LIVE == 7c7e336d0e2e820d3dbf3b2187c46421b302db17e428167309c475a8a7db24a7 || \
   $LIVE == 1899c715c8111c26ee926d8f7932672dadf3ab64a519befd047ac330d5878f70 ]] ||
 { echo "Unexpected frontend baseline: $LIVE" >&2;exit 1; }
# Confirm the real schema allows detached active personal sheets.
NULLABLE=$(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
 "SELECT is_nullable FROM information_schema.columns WHERE table_schema='hollowgate_vtt' AND table_name='character_drafts' AND column_name='campaign_id'")
[[ $NULLABLE == YES ]] || { echo "campaign_id is not nullable in production ($NULLABLE)" >&2;exit 1; }
dump=$(mktemp /opt/hollowgate/backups/.campaign-delete-63.XXXXXX)
trap 'rm -f "$dump";finish' EXIT
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$dump"
test -s "$dump"
docker exec "$PG" createdb -U hollowgate -T template0 "$DB"
created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$DB" < "$dump" >/dev/null
SQL_FILE="$ROOT/054_vtt_delete_owned_campaign.sql"
[[ -f "$SQL_FILE" ]] || { echo "Missing $SQL_FILE" >&2;exit 1; }
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$DB" < "$SQL_FILE" >/dev/null
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$DB" <<'SQL'
BEGIN;
DO $$
DECLARE
 gm uuid; player uuid; target uuid; survivor uuid; personal uuid; campaign_name text;
 n_before integer; n_after integer; sheet_before jsonb; sheet_after jsonb;
BEGIN
 SELECT u.id INTO gm FROM hollowgate_auth.users u
 WHERE u.status='active' AND u.email_verified_at IS NOT NULL
 AND EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns c WHERE c.owner_id=u.id)
 ORDER BY u.id LIMIT 1;
 IF gm IS NULL THEN RAISE EXCEPTION 'No active GM in clone';END IF;
 SELECT c.id,c.name INTO target,campaign_name FROM hollowgate_vtt.campaigns c
 WHERE c.owner_id=gm ORDER BY c.created_at LIMIT 1;
 SELECT c.id INTO survivor FROM hollowgate_vtt.campaigns c
 WHERE c.owner_id=gm AND c.id<>target ORDER BY c.created_at LIMIT 1;
 IF target IS NULL OR survivor IS NULL OR campaign_name IS NULL THEN
  RAISE EXCEPTION 'Fixture campaigns insufficient';
 END IF;
 SELECT m.user_id INTO player FROM hollowgate_vtt.campaign_members m
 WHERE m.campaign_id=target AND m.member_role='player' AND m.status='active' LIMIT 1;
 IF player IS NULL THEN
  SELECT u.id INTO player FROM hollowgate_auth.users u
  WHERE u.status='active' AND u.email_verified_at IS NOT NULL AND u.id<>gm ORDER BY u.id LIMIT 1;
  INSERT INTO hollowgate_vtt.campaign_members(campaign_id,user_id,member_role,status)
   VALUES(target,player,'player','active');
 END IF;
 INSERT INTO hollowgate_vtt.character_drafts(campaign_id,owner_id,logical_owner_id,name,status,sheet_data,ruleset)
  VALUES(target,player,player,'PG personale cancellazione QA','active','{"style":"QA"}'::jsonb,'hsc')
  RETURNING id,sheet_data INTO personal,sheet_before;
 SELECT count(*) INTO n_before FROM hollowgate_vtt.narrative_content_documents WHERE campaign_id=target;
 IF hollowgate_vtt.delete_owned_campaign(player,target,campaign_name) IS NOT NULL THEN
  RAISE EXCEPTION 'Non-owner was allowed to delete';
 END IF;
 IF hollowgate_vtt.delete_owned_campaign(gm,target,campaign_name||' ') IS NOT NULL THEN
  RAISE EXCEPTION 'Wrong confirmation was accepted';
 END IF;
 IF hollowgate_vtt.delete_owned_campaign(gm,target,campaign_name) IS DISTINCT FROM target THEN
  RAISE EXCEPTION 'Valid deletion was refused';
 END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=target) THEN
  RAISE EXCEPTION 'Campaign still exists';
 END IF;
 SELECT d.sheet_data INTO sheet_after FROM hollowgate_vtt.character_drafts d WHERE d.id=personal;
 IF sheet_after IS DISTINCT FROM sheet_before THEN
  RAISE EXCEPTION 'Personal sheet data changed';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_drafts d WHERE d.id=personal
  AND d.campaign_id IS NULL AND d.status='active' AND d.owner_id=player
  AND (d.logical_owner_id IS NULL OR d.logical_owner_id=player)) THEN
  RAISE EXCEPTION 'Personal character is not active and free';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=survivor) THEN
  RAISE EXCEPTION 'Another campaign was modified';
 END IF;
 SELECT count(*) INTO n_after FROM hollowgate_vtt.narrative_content_documents WHERE campaign_id=target;
 IF n_after<>0 THEN RAISE EXCEPTION 'NPC/monster content was not deleted';END IF;
 RAISE NOTICE 'CAMPAIGN_DELETE_CLONE_OK: owner, exact name, free active PG, sheet preserved, NPCs deleted';
END $$;
ROLLBACK;
SQL
echo CAMPAIGN_DELETE_REHEARSAL_OK
