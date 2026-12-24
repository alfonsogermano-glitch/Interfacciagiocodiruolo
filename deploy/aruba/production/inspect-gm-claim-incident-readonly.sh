#!/usr/bin/env bash
# Only GM-owned character metadata for one campaign; no sheets or invite codes.
set -Eeuo pipefail
[[ $EUID == 0 ]] || { echo 'sudo required' >&2; exit 1; }
docker exec -i hollowgate-postgres-1 psql -X -P pager=off -v ON_ERROR_STOP=1 \
 -U hollowgate -d hollowgate <<'SQL'
BEGIN READ ONLY;
SELECT d.id,d.name,d.status,d.campaign_id,d.owner_id,d.logical_owner_id,
 d.original_owner_id,d.claimable_origin,d.available_for_players,d.updated_at,
 cl.player_id AS claimant,cl.campaign_id AS claim_campaign,
 a.player_id AS assigned_player
FROM hollowgate_vtt.character_drafts d
LEFT JOIN hollowgate_vtt.character_claims cl ON cl.character_id=d.id
LEFT JOIN hollowgate_vtt.character_player_assignments a ON a.character_id=d.id
WHERE d.owner_id='3c298159-e7d1-4507-ad06-b44765968162'
 AND (d.campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b'
  OR d.claimable_origin=true
  OR d.original_owner_id IS NOT NULL)
ORDER BY d.updated_at DESC,d.id LIMIT 40;
ROLLBACK;
SQL
echo 'GM_CLAIM_INCIDENT_READONLY_OK: no data changed'
