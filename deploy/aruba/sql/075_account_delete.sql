-- Destructive account deletion, restricted to administrators.
-- The function computes the full referential closure of the target account,
-- deletes it atomically and never touches rows outside that closure.
BEGIN;
CREATE FUNCTION hollowgate_auth.user_delete_impact(p_actor uuid,p_target uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE v_result jsonb;
BEGIN
 IF NOT EXISTS(
  SELECT 1 FROM hollowgate_auth.users u
  JOIN hollowgate_auth.user_roles r ON r.user_id=u.id AND r.role='admin'
  WHERE u.id=p_actor AND u.status='active' AND u.email_verified_at IS NOT NULL
 ) THEN RAISE EXCEPTION 'Admin role required' USING ERRCODE='42501';END IF;
 IF NOT EXISTS(SELECT 1 FROM hollowgate_auth.users WHERE id=p_target) THEN
  RAISE EXCEPTION 'Account unavailable' USING ERRCODE='22023';
 END IF;
 SELECT jsonb_build_object(
  'campaigns',(SELECT count(*) FROM hollowgate_vtt.campaigns WHERE owner_id=p_target),
  'characters',(SELECT count(*) FROM hollowgate_vtt.character_drafts WHERE owner_id=p_target),
  'notes',(SELECT count(*) FROM hollowgate_vtt.campaign_notes WHERE creator_id=p_target),
  'chatMessages',(SELECT count(*) FROM hollowgate_vtt.campaign_chat_messages WHERE sender_id=p_target),
  'memberships',(SELECT count(*) FROM hollowgate_vtt.campaign_members WHERE user_id=p_target),
  'bugReports',(SELECT count(*) FROM hollowgate_vtt.bug_reports WHERE user_id=p_target)
 ) INTO v_result;
 RETURN v_result;
END $$;

CREATE FUNCTION hollowgate_auth.delete_user_account(p_actor uuid,p_target uuid,p_confirm text)
RETURNS TABLE(campaigns_deleted bigint,rows_deleted bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 v_name text;v_admin_count integer;v_campaigns bigint;v_progress integer;
 v_total bigint;v_edge record;v_join text;v_rec record;v_count bigint;
BEGIN
 IF NOT EXISTS(
  SELECT 1 FROM hollowgate_auth.users u
  JOIN hollowgate_auth.user_roles r ON r.user_id=u.id AND r.role='admin'
  WHERE u.id=p_actor AND u.status='active' AND u.email_verified_at IS NOT NULL
 ) THEN RAISE EXCEPTION 'Admin role required' USING ERRCODE='42501';END IF;
 SELECT display_name INTO v_name FROM hollowgate_auth.users WHERE id=p_target;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account unavailable' USING ERRCODE='22023';END IF;
 IF p_target=p_actor THEN RAISE EXCEPTION 'Cannot delete own account' USING ERRCODE='22023';END IF;
 IF p_confirm IS NULL OR v_name IS DISTINCT FROM p_confirm THEN
  RAISE EXCEPTION 'Confirmation does not match' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM hollowgate_auth.user_roles WHERE user_id=p_target AND role='admin') THEN
  SELECT count(*) INTO v_admin_count FROM hollowgate_auth.user_roles r
  JOIN hollowgate_auth.users u ON u.id=r.user_id
  WHERE r.role='admin' AND u.status='active' AND u.email_verified_at IS NOT NULL;
  IF v_admin_count<=1 THEN
   RAISE EXCEPTION 'Cannot delete final administrator' USING ERRCODE='22023';
  END IF;
 END IF;
 SELECT count(*) INTO v_campaigns FROM hollowgate_vtt.campaigns WHERE owner_id=p_target;
 CREATE TEMP TABLE hg_doomed(rel oid,tid tid,PRIMARY KEY(rel,tid)) ON COMMIT DROP;
 INSERT INTO hg_doomed SELECT tableoid,ctid FROM hollowgate_auth.users WHERE id=p_target;
 LOOP
  v_progress:=0;
  FOR v_edge IN
   SELECT c.conrelid AS child,c.confrelid AS parent,c.conkey,c.confkey
   FROM pg_catalog.pg_constraint c WHERE c.contype='f'
  LOOP
   SELECT string_agg(format('p.%I=c.%I',pa.attname,ca.attname),' AND ') INTO v_join
   FROM unnest(v_edge.confkey,v_edge.conkey) WITH ORDINALITY AS k(pnum,cnum,ord)
   JOIN pg_catalog.pg_attribute pa ON pa.attrelid=v_edge.parent AND pa.attnum=k.pnum
   JOIN pg_catalog.pg_attribute ca ON ca.attrelid=v_edge.child AND ca.attnum=k.cnum;
   CONTINUE WHEN v_join IS NULL;
   EXECUTE format(
    'INSERT INTO hg_doomed(rel,tid) SELECT c.tableoid,c.ctid FROM %s c JOIN %s p ON %s
      JOIN hg_doomed d ON d.rel=p.tableoid AND d.tid=p.ctid ON CONFLICT DO NOTHING',
    v_edge.child::regclass,v_edge.parent::regclass,v_join);
   GET DIAGNOSTICS v_count=ROW_COUNT;
   v_progress:=v_progress+v_count;
  END LOOP;
  EXIT WHEN v_progress=0;
 END LOOP;
 SELECT count(*) INTO v_total FROM hg_doomed;
 IF v_total>200000 THEN
  RAISE EXCEPTION 'Too much account data; manual review' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM hg_doomed
   WHERE rel::regclass::text NOT LIKE 'hollowgate_auth.%'
     AND rel::regclass::text NOT LIKE 'hollowgate_vtt.%') THEN
  RAISE EXCEPTION 'Unexpected account data schema' USING ERRCODE='22023';
 END IF;
 -- The closure above contains every referencing row, so referential triggers
 -- are disabled only inside this transaction to allow any delete order.
 PERFORM set_config('session_replication_role','replica',true);
 FOR v_rec IN SELECT rel,array_agg(tid) AS tids FROM hg_doomed GROUP BY rel LOOP
  EXECUTE format('DELETE FROM %s WHERE ctid=ANY($1::tid[])',v_rec.rel::regclass) USING v_rec.tids;
 END LOOP;
 PERFORM set_config('session_replication_role','origin',true);
 -- Bug reports intentionally have no foreign key to the account, so remove
 -- the author's reports explicitly as part of the requested full deletion.
 DELETE FROM hollowgate_vtt.bug_reports WHERE user_id=p_target;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 v_total:=v_total+v_count;
 campaigns_deleted:=v_campaigns;rows_deleted:=v_total;
 RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION hollowgate_auth.user_delete_impact(uuid,uuid),
 hollowgate_auth.delete_user_account(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_auth.user_delete_impact(uuid,uuid),
 hollowgate_auth.delete_user_account(uuid,uuid,text) TO hollowgate_api_runtime;
COMMIT;
