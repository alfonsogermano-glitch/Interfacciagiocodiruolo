#!/usr/bin/env bash
# Clone-only rehearsal; does not change production tables or containers.
set -Eeuo pipefail
umask 077
[[ $EUID == 0 ]] || { echo 'sudo required' >&2;exit 1; }
ROOT=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
PG=hollowgate-postgres-1
DB="hg_multi_claim_qa_$$"
cleanup(){ docker exec "$PG" dropdb -U hollowgate "$DB" >&2 || true; }
created=0
finish(){ if ((created));then cleanup;fi; }
trap finish EXIT
docker inspect "$PG" >/dev/null
docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
 "SELECT count(*) FROM pg_constraint WHERE conrelid='hollowgate_vtt.character_claims'::regclass AND conname='character_claims_campaign_id_player_id_key'" |
 grep -qx 1 || { echo 'Unexpected production claim constraint; stop' >&2;exit 1; }
[[ $(docker inspect -f '{{.Image}}' hollowgate-production-private-aruba-api-1) == sha256:cf0aba38451c6abb6ffafcf575e8c74b700c5c686200753676d14f8bd359898f ]] ||
 { echo 'API baseline differs from 43d' >&2;exit 1; }
[[ $(sha256sum /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html | cut -d' ' -f1) == f569c930cdd3f52fc82202e05e0deea9f1886c18f8be6ab11a5169fab0fb7333 ]] ||
 { echo 'UI baseline differs from 45' >&2;exit 1; }
dump=$(mktemp /opt/hollowgate/backups/.multi-claims-46.XXXXXX)
trap 'rm -f "$dump";finish' EXIT
docker exec "$PG" pg_dump -Fc -U hollowgate -d hollowgate > "$dump"
test -s "$dump"
docker exec "$PG" createdb -U hollowgate -T template0 "$DB"
created=1
docker exec -i "$PG" pg_restore --exit-on-error --no-owner -U hollowgate -d "$DB" < "$dump" >/dev/null
SQL_FILE="$ROOT/053_vtt_multiple_player_claims.sql"
[[ -f "$SQL_FILE" ]] || SQL_FILE="$ROOT/../sql/053_vtt_multiple_player_claims.sql"
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$DB" < "$SQL_FILE" >/dev/null
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$DB" <<'SQL'
BEGIN;
DO $$
DECLARE
 player uuid:='78e9543f-bb7c-440b-a8fb-bccb4f966295';
 campaign uuid:='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
 first_id uuid;second_id uuid;existing integer;new_count integer;
BEGIN
 SELECT count(*) INTO existing FROM hollowgate_vtt.character_claims
 WHERE player_id=player AND campaign_id=campaign;
 SELECT d.id INTO first_id FROM hollowgate_vtt.character_drafts d
 WHERE d.campaign_id=campaign AND d.status='active'
 AND d.owner_id=(SELECT owner_id FROM hollowgate_vtt.campaigns WHERE id=campaign)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_player_assignments a WHERE a.character_id=d.id)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_claims cl WHERE cl.character_id=d.id)
 ORDER BY d.created_at,d.id LIMIT 1;
 SELECT d.id INTO second_id FROM hollowgate_vtt.character_drafts d
 WHERE d.campaign_id=campaign AND d.status='active' AND d.id<>first_id
 AND d.owner_id=(SELECT owner_id FROM hollowgate_vtt.campaigns WHERE id=campaign)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_player_assignments a WHERE a.character_id=d.id)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_claims cl WHERE cl.character_id=d.id)
 ORDER BY d.created_at,d.id LIMIT 1;
 IF first_id IS NULL OR second_id IS NULL THEN RAISE EXCEPTION 'Missing two clone candidates';END IF;
 UPDATE hollowgate_vtt.character_drafts SET available_for_players=true
 WHERE id IN (first_id,second_id);
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.list_claimable_characters(player,campaign) WHERE id=first_id)
 THEN RAISE EXCEPTION 'First character not visible as claimable';END IF;
 IF hollowgate_vtt.claim_available_character(player,first_id)<>campaign
 THEN RAISE EXCEPTION 'First claim failed';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.list_claimable_characters(player,campaign) WHERE id=second_id)
 THEN RAISE EXCEPTION 'Second disappeared after first claim';END IF;
 IF hollowgate_vtt.claim_available_character(player,second_id)<>campaign
 THEN RAISE EXCEPTION 'Second claim failed';END IF;
 SELECT count(*) INTO new_count FROM hollowgate_vtt.list_player_character_claims(player,campaign);
 IF new_count<>existing+2 THEN RAISE EXCEPTION 'Claim list mismatch: %',new_count;END IF;
 IF hollowgate_vtt.release_claimed_character(player,first_id)<>first_id
 THEN RAISE EXCEPTION 'First release failed';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_vtt.list_player_character_claims(player,campaign)
  WHERE character_id=second_id) THEN RAISE EXCEPTION 'Second claim lost on release';END IF;
 RAISE NOTICE 'MULTIPLE_CLAIMS_CLONE_OK: first, second, release, surviving claim';
END $$;
ROLLBACK;
SQL
echo MULTIPLE_CLAIMS_REHEARSAL_OK
