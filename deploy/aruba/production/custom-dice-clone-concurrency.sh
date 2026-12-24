#!/usr/bin/env bash
# Two independent PostgreSQL sessions. Disposable clone only; no production DDL.
set -euo pipefail
clone_db="${1:?clone database required}"
evidence="${2:?evidence directory required}"
[[ "$clone_db" =~ ^hg_dice_clone_[0-9]{8}t[0-9]{6}z$ ]] || exit 1
[[ -d "$evidence" ]] || exit 1
clone_psql() { docker exec -i hollowgate-postgres-1 psql -X -qAt -U hollowgate -d "$clone_db" -v ON_ERROR_STOP=1 "$@"; }
[[ "$(clone_psql -c 'SELECT current_database()')" == "$clone_db" ]] || exit 1
read -r g < /proc/sys/kernel/random/uuid
read -r p < /proc/sys/kernel/random/uuid
read -r c < /proc/sys/kernel/random/uuid
read -r die < /proc/sys/kernel/random/uuid
read -r message < /proc/sys/kernel/random/uuid
clone_psql > "$evidence/concurrency-setup.log" <<SQL
BEGIN;
INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES
('$g','qa-concurrent-$g@example.invalid','Concurrent GM','active',now(),'local'),
('$p','qa-concurrent-$p@example.invalid','Concurrent Player','active',now(),'local');
INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset) VALUES('$c','$g','QA Custom concurrency','hsc');
SELECT hollowgate_vtt.set_campaign_membership('$g','$c','$p','player',true);
COMMIT;
SQL
bytes=89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da63fcff1f0003030200efa31af30000000049454e44ae426082
upload="SET ROLE hollowgate_api_runtime; SELECT image_id::text||'|'||lease_id::text FROM hollowgate_vtt.upload_member_dice_face('$p','$c','$die','image/png',1,1,decode('$bytes','hex'));"
clone_psql -c "$upload" > "$evidence/upload-one.log" & a=$!
clone_psql -c "$upload" > "$evidence/upload-two.log" & b=$!
wait "$a"
wait "$b"
IFS='|' read -r image lease_one < "$evidence/upload-one.log"
IFS='|' read -r second_image lease_two < "$evidence/upload-two.log"
[[ "$image" =~ ^[0-9a-f-]{36}$ && "$lease_one" =~ ^[0-9a-f-]{36}$ && "$lease_two" =~ ^[0-9a-f-]{36}$ ]] || exit 1
[[ "$image" == "$second_image" && "$lease_one" != "$lease_two" ]] || exit 1
payload="jsonb_build_object('visibility','public','sourceItems',jsonb_build_array(jsonb_build_object('kind','custom-die','customDie',jsonb_build_object('faces',jsonb_build_array(jsonb_build_object('visual',jsonb_build_object('kind','image','assetPath','$image','publicUrl','/vtt/campaigns/$c/dice-face-images/$image/content')))))))"
insert="SET ROLE hollowgate_api_runtime; SELECT hollowgate_vtt.insert_campaign_chat('$p','$c','$message','roll','Concurrent Custom roll',$payload);"
clone_psql -c "$insert" > "$evidence/chat-one.log" & a=$!
clone_psql -c "$insert" > "$evidence/chat-two.log" & b=$!
wait "$a"
wait "$b"
[[ "$(cat "$evidence/chat-one.log")" == "$message" && "$(cat "$evidence/chat-two.log")" == "$message" ]] || exit 1
counts="$(clone_psql -F '|' -c "SELECT
 (SELECT count(*) FROM hollowgate_vtt.dice_face_blobs WHERE campaign_id='$c'),
 (SELECT count(*) FROM hollowgate_vtt.dice_face_leases WHERE campaign_id='$c'),
 (SELECT count(*) FROM hollowgate_vtt.dice_face_publications WHERE campaign_id='$c'),
 (SELECT count(*) FROM hollowgate_vtt.campaign_chat_messages WHERE campaign_id='$c');")"
[[ "$counts" == '1|2|1|1' ]] || { echo "Unexpected concurrent counts: $counts"; exit 1; }
note="$(clone_psql -c "SET ROLE hollowgate_api_runtime; SELECT hollowgate_vtt.create_member_campaign_note('$p','$c','Concurrent Note',NULL,'shared');")"
[[ "$note" =~ ^[0-9a-f-]{36}$ ]] || exit 1
doc="jsonb_build_object('type','doc','content',jsonb_build_array(jsonb_build_object('type','paragraph','customDie',jsonb_build_object('faces',jsonb_build_array(jsonb_build_object('visual',jsonb_build_object('kind','image','assetPath','$image','publicUrl','/vtt/campaigns/$c/dice-face-images/$image/content')))))))"
clone_psql -c "SET ROLE hollowgate_api_runtime; SELECT hollowgate_vtt.save_member_campaign_note('$p','$c','$note','Concurrent Note',$doc,0,'all');" > "$evidence/note-save.log" & a=$!
clone_psql -c "SELECT hollowgate_vtt.collect_dice_faces('$c');" > "$evidence/gc.log" & b=$!
wait "$a"
wait "$b"
[[ "$(clone_psql -c "SELECT count(*) FROM hollowgate_vtt.note_dice_face_links WHERE note_id='$note' AND image_id='$image';")" == 1 ]] || exit 1
# Delete ONLY generated fixture IDs from the clone, then the caller checks
# existing production-restored rows against its pre-migration baseline.
clone_psql > "$evidence/concurrency-cleanup.log" <<SQL
BEGIN;
DELETE FROM hollowgate_vtt.campaign_chat_messages WHERE campaign_id='$c';
DELETE FROM hollowgate_vtt.campaign_notes WHERE campaign_id='$c';
DELETE FROM hollowgate_vtt.dice_face_leases WHERE campaign_id='$c';
DELETE FROM hollowgate_vtt.dice_face_links WHERE campaign_id='$c';
DELETE FROM hollowgate_vtt.dice_face_blobs WHERE campaign_id='$c';
DELETE FROM hollowgate_vtt.campaign_members WHERE campaign_id='$c';
DELETE FROM hollowgate_vtt.campaigns WHERE id='$c';
DELETE FROM hollowgate_auth.users WHERE id IN('$g','$p');
COMMIT;
SQL
echo CUSTOM_DICE_POSTGRES_CONCURRENCY_OK
