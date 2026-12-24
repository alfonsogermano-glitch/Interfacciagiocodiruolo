import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const gm='10000000-0000-4000-8000-000000000001';
const player='10000000-0000-4000-8000-000000000002';
const outsider='10000000-0000-4000-8000-000000000003';
const campaign='20000000-0000-4000-8000-000000000001';
test('SQL 043 author privacy and SQL 044 one-click Show preserve private children atomically',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`
   CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_vtt;
  `);
  await db.exec(readFileSync(new URL('../sql/001_auth_foundation.sql',import.meta.url),'utf8'));
  await db.exec(`
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid REFERENCES hollowgate_auth.users(id),name text,ruleset text);
   CREATE TABLE hollowgate_vtt.visual_assets(id uuid PRIMARY KEY,source_data bytea);
   GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;
  `);
  for(const name of ['015_vtt_campaign_notes','016_vtt_campaign_members','017_vtt_campaign_note_folders',
   '018_vtt_campaign_note_folders_link','021_vtt_campaign_note_member_writes','024_vtt_campaign_note_scope_transitions']){
   await db.exec(readFileSync(new URL('../sql/'+name+'.sql',import.meta.url),'utf8'));
  }
  await db.query(`INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at)
   VALUES($1,'gm@example.invalid','GM','active',now()),($2,'player@example.invalid','Player','active',now()),
    ($3,'outsider@example.invalid','Outsider','active',now())`,
   [gm,player,outsider]);
  await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'Existing','hsc')",[campaign,gm]);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  const note=(await db.query("SELECT hollowgate_vtt.create_member_campaign_note($1,$2,'Original',NULL,'shared') AS id",
   [player,campaign])).rows[0].id;
  const save=(actor,privacy,title='Original')=>db.query(
   "SELECT hollowgate_vtt.save_member_campaign_note($1,$2,$3,$4,'{\"type\":\"doc\"}',0,$5) AS id",
   [actor,campaign,note,title,privacy]);
  // Demonstrate the old bug before installing the restriction.
  assert.equal((await save(player,'private')).rows[0].id,note);
  assert.equal((await save(gm,'all')).rows[0].id,note,'Pre-043 GM could override another author');
  await save(player,'private');
  const snapshot=JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows);
  await db.exec(readFileSync(new URL('../sql/043_vtt_note_author_visibility.sql',import.meta.url),'utf8'));
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows),snapshot,
   'Installing the restriction must not rewrite any existing Note');
  assert.equal((await save(gm,'all','Forbidden')).rows[0].id,null);
  assert.equal((await save(gm,'private','Permitted GM edit')).rows[0].id,note);
  assert.equal((await save(outsider,'all')).rows[0].id,null);
   assert.equal((await save(player,'all','Author public')).rows[0].id,note);
   assert.equal((await save(gm,'private','Stale GM snapshot')).rows[0].id,null);
   // Both actors may edit shared content. Without an expected revision, a
   // delayed save based on an older snapshot replaces the newer title.
   assert.equal((await save(gm,'all','GM newer content')).rows[0].id,note);
   assert.equal((await save(player,'all','Player stale content')).rows[0].id,note);
   assert.equal((await db.query('SELECT title FROM hollowgate_vtt.campaign_notes WHERE id=$1',[note]))
    .rows[0].title,'Player stale content','document the current last-write-wins limitation');
  const beforeRehearsal=JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows);
  // Reproduce the production-clone failure: fewer than two real verified
  // accounts. Synthetic clone fixtures must not depend on these identities.
  await db.query('UPDATE hollowgate_auth.users SET email_verified_at=NULL WHERE id<>$1',[gm]);
  const unverifiedUsers=JSON.stringify((await db.query('SELECT * FROM hollowgate_auth.users ORDER BY id')).rows);
  const smoke=readFileSync(new URL('./note-author-visibility-clone.sql',import.meta.url),'utf8')
   .replace(/^\\set.*$/mg,'');
  await db.exec(smoke);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_auth.users ORDER BY id')).rows),unverifiedUsers,
   'Synthetic users must roll back and real account status must not change');
  await db.query('UPDATE hollowgate_auth.users SET email_verified_at=now() WHERE id<>$1',[gm]);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows),beforeRehearsal,
   'Clone QA fixtures and changes must roll back completely');
  const root=(await db.query("SELECT hollowgate_vtt.create_member_campaign_note($1,$2,'GM root',NULL,'shared') AS id",
   [gm,campaign])).rows[0].id;
  const child=(await db.query("SELECT hollowgate_vtt.create_member_campaign_note($1,$2,'Private child',$3,NULL) AS id",
   [gm,campaign,root])).rows[0].id;
  const move=target=>db.query('SELECT hollowgate_vtt.move_gm_campaign_note_scope($1,$2,$3,$4) AS id',
   [gm,campaign,root,target]);
  await move('gm');await move('shared');
  assert.equal((await db.query('SELECT visibility FROM hollowgate_vtt.campaign_notes WHERE id=$1',[root])).rows[0].visibility,
   'private','Reproduce the double-step Show defect before SQL 044');
  const before044=JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows);
  const saveDefinition=(await db.query("SELECT pg_get_functiondef('hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)'::regprocedure) AS body")).rows[0].body;
  await db.exec(readFileSync(new URL('../sql/044_vtt_gm_note_show_atomic.sql',import.meta.url),'utf8'));
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows),before044,
   'Installing 044 must not rewrite any existing Note');
  assert.equal((await db.query("SELECT pg_get_functiondef('hollowgate_vtt.save_member_campaign_note(uuid,uuid,uuid,text,jsonb,integer,text)'::regprocedure) AS body")).rows[0].body,
   saveDefinition,'SQL 044 must not replace or weaken the author-only save routine');
  await db.exec(readFileSync(new URL('./gm-note-show-atomic-clone.sql',import.meta.url),'utf8').replace(/^\\set.*$/mg,''));
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows),before044);
   await move('gm');
   assert.ok(!(await db.query('SELECT id FROM hollowgate_vtt.list_member_campaign_notes($1,$2,NULL)',
    [player,campaign])).rows.some(n=>n.id===root),
    'GM-only Note must not be listed for an active player');
  const hiddenSnapshot=JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows);
  await db.exec(`CREATE FUNCTION pg_temp.fail_child_transition() RETURNS trigger LANGUAGE plpgsql AS $$
   BEGIN RAISE EXCEPTION 'Injected child write failure';END $$;
   CREATE TRIGGER fail_child_transition BEFORE UPDATE ON hollowgate_vtt.campaign_notes
    FOR EACH ROW WHEN(NEW.parent_note_id IS NOT NULL) EXECUTE FUNCTION pg_temp.fail_child_transition();`);
  await assert.rejects(()=>move('shared'),/Injected child write failure/);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows),hiddenSnapshot,
   'Failed child write must roll back root scope and visibility too');
  await db.exec('DROP TRIGGER fail_child_transition ON hollowgate_vtt.campaign_notes');
  await db.exec('SET ROLE hollowgate_api_runtime');
  assert.equal((await move('shared')).rows[0].id,root);
  await db.exec('RESET ROLE');
  assert.equal((await db.query('SELECT visibility FROM hollowgate_vtt.campaign_notes WHERE id=$1',[root])).rows[0].visibility,'all');
  assert.equal((await db.query('SELECT visibility FROM hollowgate_vtt.campaign_notes WHERE id=$1',[child])).rows[0].visibility,'private');
  assert.ok((await db.query('SELECT id FROM hollowgate_vtt.list_member_campaign_notes($1,$2,NULL)',[player,campaign])).rows.some(n=>n.id===root),
   'Player sees the root immediately after one Show call');
   assert.ok(!(await db.query('SELECT id FROM hollowgate_vtt.list_member_campaign_notes($1,$2,$3)',[player,campaign,root])).rows.some(n=>n.id===child),
    'Private child remains unreadable by player');
   assert.deepEqual((await db.query('SELECT id FROM hollowgate_vtt.list_member_campaign_notes($1,$2,NULL)',
    [outsider,campaign])).rows,[],'outsider cannot list shared campaign Notes');
  await db.exec('SET ROLE hollowgate_api_runtime');
  assert.equal((await save(gm,'private')).rows[0].id,null);
  assert.equal((await save(player,'private')).rows[0].id,note);
  await assert.rejects(()=>db.query("UPDATE hollowgate_vtt.campaign_notes SET visibility='all'"));
  await db.exec('RESET ROLE');
   await db.query("UPDATE hollowgate_vtt.campaign_members SET status='revoked' WHERE user_id=$1",[player]);
   assert.equal((await save(player,'all')).rows[0].id,null);
   assert.deepEqual((await db.query('SELECT id FROM hollowgate_vtt.list_member_campaign_notes($1,$2,NULL)',
    [player,campaign])).rows,[],'revoked member cannot list shared campaign Notes');
 }finally{await db.close();}
});
