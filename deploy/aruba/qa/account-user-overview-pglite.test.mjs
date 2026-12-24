// Isolated PostgreSQL/WASM rehearsal of the admin user overview aggregates.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const migration=readFileSync(new URL('../sql/076_account_user_overview.sql',import.meta.url),'utf8');
const id=n=>`a1460000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [admin,gm,player,campaignA,campaignB,pgGm,pgPlayer,entity]=[1,2,3,4,5,6,7,8].map(id);
const avatar='data:image/jpeg;base64,AAAA';
test('admin overview reports owned campaigns, players, narrative counts and server media',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`
   CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,email text,display_name text,status text,
    email_verified_at timestamptz,created_at timestamptz DEFAULT now(),avatar_url text);
   CREATE TABLE hollowgate_auth.user_roles(user_id uuid PRIMARY KEY,role text);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid);
   CREATE TABLE hollowgate_vtt.visual_assets(campaign_id uuid,source_data bytea,thumbnail_data bytea);
   CREATE TABLE hollowgate_vtt.character_drafts(id uuid PRIMARY KEY,campaign_id uuid,owner_id uuid);
   CREATE TABLE hollowgate_vtt.character_portraits(character_id uuid,bytes bytea);
   CREATE TABLE hollowgate_vtt.character_portrait_sources(character_id uuid,bytes bytea);
   CREATE TABLE hollowgate_vtt.personal_character_media(character_id uuid,bytes bytea);
   CREATE TABLE hollowgate_vtt.note_image_blobs(campaign_id uuid,bytes bytea);
   CREATE TABLE hollowgate_vtt.dice_face_blobs(campaign_id uuid,bytes bytea);
   CREATE TABLE hollowgate_vtt.chat_attachments(uploader_id uuid,bytes bytea);
   CREATE TABLE hollowgate_vtt.catalog_entities(kind text,id uuid,owner_id uuid);
   CREATE TABLE hollowgate_vtt.catalog_entity_media(kind text,entity_id uuid,bytes bytea);
   CREATE TABLE hollowgate_vtt.campaign_members(campaign_id uuid,user_id uuid,member_role text);
   CREATE TABLE hollowgate_vtt.narrative_content_documents(id uuid,campaign_id uuid,kind text);
   REVOKE ALL ON SCHEMA hollowgate_auth,hollowgate_vtt FROM PUBLIC;
   GRANT USAGE ON SCHEMA hollowgate_auth,hollowgate_vtt TO hollowgate_api_runtime;
  `);
  await db.exec(migration);
  await db.query(`INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,avatar_url)
   VALUES($1,'admin@fixture.invalid','Admin','active',now(),NULL),
    ($2,'gm@fixture.invalid','GM','active',now(),NULL),
    ($3,'player@fixture.invalid','Player','active',now(),$4)`,[admin,gm,player,avatar]);
  await db.query(`INSERT INTO hollowgate_auth.user_roles VALUES($1,'admin'),($2,'standard'),($3,'standard')`,
   [admin,gm,player]);
  await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2),($3,$4)',[campaignA,gm,campaignB,player]);
  await db.query(`INSERT INTO hollowgate_vtt.campaign_members VALUES($1,$2,'player'),($3,$2,'gm')`,
   [campaignA,player,campaignB]);
  await db.query(`INSERT INTO hollowgate_vtt.character_drafts VALUES($1,$2,$3),($4,$5,$6)`,
   [pgGm,campaignA,gm,pgPlayer,campaignB,player]);
  await db.query('INSERT INTO hollowgate_vtt.visual_assets VALUES($1,decode(repeat(\'01\',100),\'hex\'),decode(repeat(\'02\',10),\'hex\')),($2,decode(repeat(\'03\',50),\'hex\'),NULL)',
   [campaignA,campaignB]);
  await db.query('INSERT INTO hollowgate_vtt.note_image_blobs VALUES($1,decode(repeat(\'04\',200),\'hex\'))',[campaignA]);
  await db.query('INSERT INTO hollowgate_vtt.dice_face_blobs VALUES($1,decode(repeat(\'05\',300),\'hex\'))',[campaignA]);
  await db.query('INSERT INTO hollowgate_vtt.character_portraits VALUES($1,decode(repeat(\'06\',400),\'hex\'))',[pgGm]);
  await db.query('INSERT INTO hollowgate_vtt.character_portrait_sources VALUES($1,decode(repeat(\'07\',500),\'hex\'))',[pgGm]);
  await db.query('INSERT INTO hollowgate_vtt.personal_character_media VALUES($1,decode(repeat(\'08\',600),\'hex\')),($2,decode(repeat(\'09\',70),\'hex\'))',[pgGm,pgPlayer]);
  await db.query('INSERT INTO hollowgate_vtt.chat_attachments VALUES($1,decode(repeat(\'0a\',80),\'hex\'))',[player]);
  await db.query('INSERT INTO hollowgate_vtt.catalog_entities VALUES(\'characters\',$1,$2)',[entity,player]);
  await db.query('INSERT INTO hollowgate_vtt.catalog_entity_media VALUES(\'characters\',$1,decode(repeat(\'0b\',90),\'hex\'))',[entity]);
  await db.query(`INSERT INTO hollowgate_vtt.narrative_content_documents VALUES
   (gen_random_uuid(),$1,'npcs'),(gen_random_uuid(),$1,'monsters'),(gen_random_uuid(),$2,'npcs')`,[campaignA,campaignB]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  const names={[admin]:'Admin',[gm]:'GM',[player]:'Player'};
  const rows=async(actor)=>(await db.query(
   'SELECT * FROM hollowgate_auth.list_admin_user_overview($1)',[actor])).rows
   .sort((a,b)=>names[a.user_id].localeCompare(names[b.user_id]));
  assert.deepEqual(await rows(player),[],'a standard account cannot read the overview');
  const all=await rows(admin);
  assert.deepEqual(all.map(r=>[names[r.user_id],r.campaigns,r.joined_campaigns,r.characters,r.npcs,r.monsters,r.storage_bytes]),
   [['Admin',0,0,0,0,0,0],
    ['GM',1,0,1,1,1,2110],
    ['Player',1,1,1,1,0,avatar.length+50+70+80+90]]);
 }finally{await db.close();}
});
