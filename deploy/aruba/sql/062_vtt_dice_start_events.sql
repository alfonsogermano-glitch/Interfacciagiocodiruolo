-- Transient, authorized animation start. The chat result is still committed
-- separately after the roller's animation settles. NOTIFY contains only scope.
BEGIN;
CREATE TABLE hollowgate_vtt.campaign_dice_starts(
 id uuid PRIMARY KEY,
 campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
 sender_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
 roll jsonb NOT NULL CHECK(jsonb_typeof(roll)='object' AND octet_length(roll::text)<=100000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX campaign_dice_starts_active_idx ON hollowgate_vtt.campaign_dice_starts(campaign_id,created_at);
REVOKE ALL ON hollowgate_vtt.campaign_dice_starts FROM PUBLIC,hollowgate_api_runtime;

CREATE FUNCTION hollowgate_vtt.start_campaign_dice(p_user uuid,p_campaign uuid,p_id uuid,p_roll jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE inserted uuid;
BEGIN
 IF hollowgate_vtt.campaign_member_role(p_user,p_campaign) IS NULL
  OR p_roll IS NULL OR jsonb_typeof(p_roll)<>'object'
  OR p_roll->>'id' IS DISTINCT FROM p_id::text
  OR p_roll->>'campaignId' IS DISTINCT FROM p_campaign::text
  OR p_roll->>'rollerId' IS DISTINCT FROM p_user::text
  OR p_roll->>'visibility' IS DISTINCT FROM 'public'
  OR octet_length(p_roll::text)>100000 THEN RETURN false;END IF;
 DELETE FROM hollowgate_vtt.campaign_dice_starts
 WHERE created_at<clock_timestamp()-interval '1 day';
 INSERT INTO hollowgate_vtt.campaign_dice_starts(id,campaign_id,sender_id,roll)
 VALUES(p_id,p_campaign,p_user,p_roll) ON CONFLICT(id) DO NOTHING RETURNING id INTO inserted;
 IF inserted IS NOT NULL THEN
  PERFORM pg_catalog.pg_notify('hollowgate_chat_changed',p_campaign::text);
 END IF;
 RETURN inserted IS NOT NULL;
END $$;
CREATE FUNCTION hollowgate_vtt.list_campaign_dice_starts(p_user uuid,p_campaign uuid)
RETURNS TABLE(id uuid,sender_id uuid,roll jsonb,created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT s.id,s.sender_id,s.roll,s.created_at
 FROM hollowgate_vtt.campaign_dice_starts s
 WHERE s.campaign_id=p_campaign
  AND hollowgate_vtt.campaign_member_role(p_user,p_campaign) IS NOT NULL
  AND s.created_at>clock_timestamp()-interval '12 seconds'
 ORDER BY s.created_at,s.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.start_campaign_dice(uuid,uuid,uuid,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_campaign_dice_starts(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.start_campaign_dice(uuid,uuid,uuid,jsonb) TO hollowgate_api_runtime;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_campaign_dice_starts(uuid,uuid) TO hollowgate_api_runtime;
COMMIT;
