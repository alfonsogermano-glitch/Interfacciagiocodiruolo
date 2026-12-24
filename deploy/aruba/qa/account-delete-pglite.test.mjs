// Isolated PostgreSQL/WASM rehearsal of the destructive account deletion.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const migration=readFileSync(new URL('../sql/075_account_delete.sql',import.meta.url),'utf8');
const id=n=>`a1420000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [admin,victim,bystander,campaignA,campaignB,charA1,charA2,charB,noteA1,noteA2,noteB1,noteB2,chatA1,chatA2,chatB1,chatB2]=
 [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16].map(id);
test('admin deletion removes the full referential closure and preserves other accounts',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`
   CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,email text,display_name text,status text,
    email_verified_at timestamptz,avatar_url text,updated_at timestamptz,created_at timestamptz DEFAULT now());
   CREATE TABLE hollowgate_auth.user_roles(user_id uuid PRIMARY KEY REFERENCES hollowgate_auth.users(id) ON DELETE CASCADE,role text);
   CREATE TABLE hollowgate_auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES hollowgate_auth.users(id) ON DELETE CASCADE);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid NOT NULL REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,name text);
   CREATE TABLE hollowgate_vtt.campaign_members(campaign_id uuid REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
    user_id uuid REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,PRIMARY KEY(campaign_id,user_id));
   CREATE TABLE hollowgate_vtt.character_drafts(id uuid PRIMARY KEY,campaign_id uuid REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
    owner_id uuid REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT);
   CREATE TABLE hollowgate_vtt.campaign_notes(id uuid PRIMARY KEY,campaign_id uuid REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
    creator_id uuid REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT,
    parent_note_id uuid REFERENCES hollowgate_vtt.campaign_notes(id) ON DELETE RESTRICT);
   CREATE TABLE hollowgate_vtt.campaign_chat_messages(id uuid PRIMARY KEY,
    campaign_id uuid REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
    sender_id uuid REFERENCES hollowgate_auth.users(id) ON DELETE RESTRICT);
   CREATE TABLE hollowgate_vtt.bug_reports(id uuid PRIMARY KEY,user_id uuid,message text);
   REVOKE ALL ON SCHEMA hollowgate_auth,hollowgate_vtt FROM PUBLIC;
   REVOKE ALL ON ALL TABLES IN SCHEMA hollowgate_auth,hollowgate_vtt FROM PUBLIC;
   GRANT USAGE ON SCHEMA hollowgate_auth,hollowgate_vtt TO hollowgate_api_runtime;
  `);
  await db.exec(migration);
  await db.query(`INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at)
   VALUES($1,'admin@fixture.invalid','Admin','active',now()),
    ($2,'victim@fixture.invalid','Victim','active',now()),
    ($3,'bystander@fixture.invalid','Bystander','active',now())`,[admin,victim,bystander]);
  await db.query(`INSERT INTO hollowgate_auth.user_roles VALUES($1,'admin'),($2,'standard'),($3,'standard')`,
   [admin,victim,bystander]);
  await db.query('INSERT INTO hollowgate_auth.sessions VALUES(gen_random_uuid(),$1)',[victim]);
  await db.query(`INSERT INTO hollowgate_vtt.campaigns VALUES($1,$3,'A'),($2,$4,'B')`,
   [campaignA,campaignB,victim,bystander]);
  await db.query(`INSERT INTO hollowgate_vtt.campaign_members VALUES($1,$3),($1,$4),($2,$3),($2,$4)`,
   [campaignA,campaignB,victim,bystander]);
  await db.query(`INSERT INTO hollowgate_vtt.character_drafts VALUES($1,$3,$5),($2,$3,$6),($7,$4,$6)`,
   [charA1,charA2,campaignA,campaignB,victim,bystander,charB]);
  // A two-note RESTRICT chain owned by the victim, plus bystander notes.
  await db.query(`INSERT INTO hollowgate_vtt.campaign_notes(id,campaign_id,creator_id,parent_note_id)
   VALUES($1,$3,$5,NULL),($2,$3,$5,$1),($7,$4,$6,NULL),($8,$4,$5,NULL)`,
   [noteA1,noteA2,campaignA,campaignB,victim,bystander,noteB1,noteB2]);
  await db.query(`INSERT INTO hollowgate_vtt.campaign_chat_messages VALUES
   (gen_random_uuid(),$1,$3),(gen_random_uuid(),$1,$4),(gen_random_uuid(),$2,$4),(gen_random_uuid(),$2,$3)`,
   [campaignA,campaignB,victim,bystander]);
  await db.query(`INSERT INTO hollowgate_vtt.bug_reports VALUES($1,$2,'report')`,[id(99),victim]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  const impact=async(actor,target)=>(await db.query(
   'SELECT hollowgate_auth.user_delete_impact($1,$2) AS impact',[actor,target])).rows[0].impact;
  assert.deepEqual(await impact(admin,victim),
   {campaigns:1,characters:1,notes:3,chatMessages:2,memberships:2,bugReports:1});
  await assert.rejects(impact(victim,victim),/Admin role required/);
  const remove=(actor,target,confirm)=>db.query(
   'SELECT * FROM hollowgate_auth.delete_user_account($1,$2,$3)',[actor,target,confirm]);
  await assert.rejects(remove(victim,bystander,'Bystander'),/Admin role required/);
  await assert.rejects(remove(admin,admin,'Admin'),/Cannot delete own account/);
  await assert.rejects(remove(admin,victim,'Wrong'),/Confirmation does not match/);
  assert.deepEqual((await remove(admin,victim,'Victim')).rows,[{campaigns_deleted:1,rows_deleted:16}]);
  await db.exec('RESET ROLE');
  const count=async(sql,params=[])=>(await db.query(sql,params)).rows[0].n;
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_auth.users WHERE id=$1',[victim]),0);
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_auth.users WHERE id IN ($1,$2)',[admin,bystander]),2);
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_vtt.campaigns WHERE id=$1',[campaignA]),0);
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_vtt.campaigns WHERE id=$1',[campaignB]),1);
  for(const [table,column] of [['campaign_members','user_id'],['character_drafts','owner_id'],
   ['campaign_notes','creator_id'],['campaign_chat_messages','sender_id']])
   assert.equal(await count(`SELECT count(*)::int n FROM hollowgate_vtt.${table} WHERE ${column}=$1`,[victim]),0,
    `${table} still references the deleted account`);
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_vtt.campaign_members WHERE user_id=$1',[bystander]),1);
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_vtt.character_drafts WHERE owner_id=$1',[bystander]),1);
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_vtt.campaign_notes WHERE creator_id=$1',[bystander]),1);
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_vtt.campaign_chat_messages WHERE sender_id=$1',[bystander]),1);
  assert.equal(await count('SELECT count(*)::int n FROM hollowgate_vtt.bug_reports WHERE user_id=$1',[victim]),0);
 }finally{await db.close();}
});
