#!/usr/bin/env bash
# Incident-specific, read-only snapshot. No sheet contents, tokens or invite codes.
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
docker exec -i hollowgate-postgres-1 psql -X -P pager=off -v ON_ERROR_STOP=1 \
 -U hollowgate -d hollowgate <<'SQL'
BEGIN READ ONLY;
SELECT c.id AS campaign_id,c.name AS campaign,u.id AS player_id,u.display_name AS player,
 m.status AS membership_status,m.member_role
FROM hollowgate_vtt.campaigns c
JOIN hollowgate_auth.users u ON u.id='78e9543f-bb7c-440b-a8fb-bccb4f966295'
LEFT JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=c.id AND m.user_id=u.id
WHERE c.id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
SELECT d.id,d.name,d.status,d.campaign_id,d.owner_id,d.logical_owner_id,
 d.original_owner_id,d.claimable_origin,d.available_for_players,
 a.campaign_id AS personal_attachment_campaign,
 cl.campaign_id AS claim_campaign,cl.player_id AS claimant
FROM hollowgate_vtt.character_drafts d
LEFT JOIN hollowgate_vtt.personal_character_campaigns a ON a.character_id=d.id
LEFT JOIN hollowgate_vtt.character_claims cl ON cl.character_id=d.id
WHERE d.logical_owner_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'
 OR (a.player_id='78e9543f-bb7c-440b-a8fb-bccb4f966295')
 OR (cl.player_id='78e9543f-bb7c-440b-a8fb-bccb4f966295')
ORDER BY d.name,d.id LIMIT 30;
SELECT character_id,campaign_id,player_id
FROM hollowgate_vtt.character_player_assignments
WHERE player_id='78e9543f-bb7c-440b-a8fb-bccb4f966295'
ORDER BY character_id LIMIT 30;
ROLLBACK;
SQL
echo 'VINCENZO_INCIDENT_READONLY_OK: no data changed'
