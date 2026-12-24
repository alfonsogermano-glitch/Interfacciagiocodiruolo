-- Player session "Schede" must show only campaign-native PGs that have a real
-- player assignment. Unassigned campaign records stay visible to the GM and
-- remain claimable through the existing unfiltered read helpers.
BEGIN;
CREATE FUNCTION hollowgate_vtt.list_assigned_member_player_character_sheets(
 p_player uuid,p_campaign uuid)
RETURNS TABLE(id uuid,campaign_id uuid,owner_id uuid,name text,
 sheet_data jsonb,status text,created_at timestamptz,updated_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.*
 FROM hollowgate_vtt.list_member_player_character_sheets(p_player,p_campaign) s
 WHERE EXISTS(
  SELECT 1 FROM hollowgate_vtt.character_player_assignments a
  JOIN hollowgate_vtt.campaign_members m ON m.campaign_id=a.campaign_id
   AND m.user_id=a.player_id AND m.status='active' AND m.member_role='player'
  JOIN hollowgate_auth.users u ON u.id=a.player_id
   AND u.status='active' AND u.email_verified_at IS NOT NULL
  WHERE a.character_id=s.id AND a.campaign_id=s.campaign_id)
 ORDER BY s.created_at,s.id LIMIT 1001
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)
 FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)
 TO hollowgate_api_runtime;
COMMIT;
