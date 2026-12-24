import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const sql=readFileSync(new URL('../sql/079_vtt_campaign_leave_and_notification_reads.sql',import.meta.url),'utf8');
const owner='30000000-0000-4000-8000-000000000001';
const player='30000000-0000-4000-8000-000000000002';
const outsider='30000000-0000-4000-8000-000000000003';
const campaign='30000000-0000-4000-8000-000000000004';
const sheet='30000000-0000-4000-8000-000000000005';
const gmSheet='30000000-0000-4000-8000-000000000006';
const notice='30000000-0000-4000-8000-000000000007';
test('only the member leaves; personal sheets survive and notifications are recipient-only',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth; CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid);
   CREATE TABLE hollowgate_vtt.campaign_members(campaign_id uuid,user_id uuid,member_role text,status text,updated_at timestamptz);
   CREATE TABLE hollowgate_vtt.character_drafts(id uuid PRIMARY KEY,campaign_id uuid,owner_id uuid,
    logical_owner_id uuid,sheet_data jsonb,updated_at timestamptz);
   CREATE TABLE hollowgate_vtt.character_player_assignments(character_id uuid,campaign_id uuid,player_id uuid);
   CREATE TABLE hollowgate_vtt.character_claims(character_id uuid,campaign_id uuid,player_id uuid);
   CREATE TABLE hollowgate_vtt.personal_character_campaigns(character_id uuid,campaign_id uuid,player_id uuid);
   CREATE TABLE hollowgate_vtt.notifications(id uuid PRIMARY KEY,user_id uuid,type text,read boolean);
   CREATE TABLE hollowgate_vtt.campaign_targeted_invites(id uuid PRIMARY KEY,invitee_id uuid);
   REVOKE ALL ON SCHEMA hollowgate_auth,hollowgate_vtt FROM PUBLIC;
   REVOKE ALL ON ALL TABLES IN SCHEMA hollowgate_auth,hollowgate_vtt FROM PUBLIC;
   GRANT USAGE ON SCHEMA hollowgate_auth,hollowgate_vtt TO hollowgate_api_runtime;`);
  await db.exec(sql);
  await db.query(`INSERT INTO hollowgate_auth.users VALUES
   ($1,'active',now()),($2,'active',now()),($3,'active',now())`,[owner,player,outsider]);
  await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[campaign,owner]);
  await db.query(`INSERT INTO hollowgate_vtt.campaign_members VALUES
   ($1,$2,'player','active',now())`,[campaign,player]);
  await db.query(`INSERT INTO hollowgate_vtt.character_drafts VALUES
   ($1,$3,$2,$2,'{"name":"Personal"}',now()),
   ($4,$3,$5,NULL,'{"name":"GM"}',now())`,[sheet,player,campaign,gmSheet,owner]);
  await db.query(`INSERT INTO hollowgate_vtt.character_player_assignments VALUES
   ($1,$3,$2),($4,$3,$2)`,[sheet,player,campaign,gmSheet]);
  await db.query('INSERT INTO hollowgate_vtt.character_claims VALUES($1,$3,$2)',[sheet,player,campaign]);
  await db.query('INSERT INTO hollowgate_vtt.notifications VALUES($1,$2,$3,false)',[notice,player,'campaign_invite']);
  await db.query('INSERT INTO hollowgate_vtt.campaign_targeted_invites VALUES($1,$2)',[notice,player]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  assert.equal((await db.query('SELECT hollowgate_vtt.mark_campaign_invite_read($1,$2) AS ok',[outsider,notice])).rows[0].ok,false);
  assert.equal((await db.query('SELECT hollowgate_vtt.mark_campaign_invite_read($1,$2) AS ok',[player,notice])).rows[0].ok,true);
  assert.equal((await db.query('SELECT hollowgate_vtt.leave_joined_campaign($1,$2) AS ok',[owner,campaign])).rows[0].ok,false);
  assert.equal((await db.query('SELECT hollowgate_vtt.leave_joined_campaign($1,$2) AS ok',[outsider,campaign])).rows[0].ok,false);
  assert.equal((await db.query('SELECT hollowgate_vtt.leave_joined_campaign($1,$2) AS ok',[player,campaign])).rows[0].ok,true);
  assert.equal((await db.query('SELECT hollowgate_vtt.leave_joined_campaign($1,$2) AS ok',[player,campaign])).rows[0].ok,false);
  await db.exec('RESET ROLE');
  assert.equal((await db.query('SELECT read FROM hollowgate_vtt.notifications WHERE id=$1',[notice])).rows[0].read,true);
  const drafts=(await db.query('SELECT id,campaign_id,sheet_data FROM hollowgate_vtt.character_drafts ORDER BY id')).rows;
  assert.equal(drafts.length,2);
  assert.equal(drafts[0].campaign_id,null);
  assert.deepEqual(drafts[0].sheet_data,{name:'Personal'});
  assert.equal(drafts[1].campaign_id,campaign);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.character_player_assignments')).rows[0].n,0);
  assert.equal((await db.query('SELECT status FROM hollowgate_vtt.campaign_members')).rows[0].status,'revoked');
 }finally{await db.close();}
});
