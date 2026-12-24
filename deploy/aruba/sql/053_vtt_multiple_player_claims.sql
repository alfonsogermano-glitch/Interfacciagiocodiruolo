-- One account may represent several physical players in the same campaign.
-- Preserve every existing claim/assignment and keep one claimant per character.
BEGIN;
ALTER TABLE hollowgate_vtt.character_claims
 DROP CONSTRAINT IF EXISTS character_claims_campaign_id_player_id_key;
CREATE INDEX IF NOT EXISTS character_claims_campaign_player_idx
 ON hollowgate_vtt.character_claims(campaign_id,player_id);

CREATE OR REPLACE FUNCTION hollowgate_vtt.list_claimable_characters(
 p_player uuid,p_campaign uuid)
RETURNS TABLE(id uuid,campaign_id uuid,owner_id uuid,name text,
 sheet_data jsonb,status text,created_at timestamptz,updated_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.* FROM hollowgate_vtt.list_member_player_character_sheets(p_player,p_campaign) s
 JOIN hollowgate_vtt.character_drafts d ON d.id=s.id AND d.available_for_players=true
 WHERE NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_player_assignments a
  WHERE a.character_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM hollowgate_vtt.character_claims cl
  WHERE cl.character_id=s.id)
 ORDER BY s.created_at,s.id LIMIT 100
$$;

CREATE OR REPLACE FUNCTION hollowgate_vtt.list_player_character_claims(
 p_player uuid,p_campaign uuid)
RETURNS TABLE(character_id uuid,claimed_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT cl.character_id,cl.claimed_at
 FROM hollowgate_vtt.character_claims cl
 JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=cl.campaign_id
  AND m.user_id=cl.player_id AND m.status='active' AND m.member_role='player'
 JOIN hollowgate_auth.users u ON u.id=m.user_id
  AND u.status='active' AND u.email_verified_at IS NOT NULL
 WHERE cl.player_id=p_player AND cl.campaign_id=p_campaign
 ORDER BY cl.claimed_at,cl.character_id LIMIT 100
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_player_character_claims(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_player_character_claims(uuid,uuid)
 TO hollowgate_api_runtime;
COMMIT;
