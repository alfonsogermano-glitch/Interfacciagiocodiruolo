import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const id=n=>'e3000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),outsider=id(3),campaign=id(4),character=id(5);
const npc=id(6),monster=id(7),asset=id(8),hiddenAsset=id(9);
const sql=readFileSync(new URL('../sql/047_vtt_player_sheet_reads.sql',import.meta.url),'utf8');

test('player sheet SQL projects public data and rechecks membership, claim and media',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth; CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid);
   CREATE TABLE hollowgate_vtt.campaign_members(campaign_id uuid,user_id uuid,status text,member_role text);
   CREATE TABLE hollowgate_vtt.character_drafts(id uuid PRIMARY KEY,campaign_id uuid,owner_id uuid,
    name text,sheet_data jsonb,status text,available_for_players boolean,
    created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
   CREATE TABLE hollowgate_vtt.character_claims(character_id uuid,campaign_id uuid,player_id uuid);
   CREATE TABLE hollowgate_vtt.character_player_assignments(character_id uuid,campaign_id uuid,player_id uuid);
   CREATE TABLE hollowgate_vtt.character_portraits(character_id uuid,mime_type text,bytes bytea);
   CREATE TABLE hollowgate_vtt.narrative_content_documents(id uuid,campaign_id uuid,kind text,payload jsonb);
   CREATE TABLE hollowgate_vtt.visual_assets(id uuid PRIMARY KEY,campaign_id uuid,name text,asset_type text,
    thumbnail_mime text,thumbnail_data bytea,source_mime text,source_data bytea,
    created_at timestamptz DEFAULT now());`);
  await db.exec(sql);
  for(const user of [gm,player,outsider])
   await db.query("INSERT INTO hollowgate_auth.users VALUES($1,'active',now())",[user]);
  await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[campaign,gm]);
  await db.query("INSERT INTO hollowgate_vtt.campaign_members VALUES($1,$2,'active','player')",[campaign,player]);
  await db.query(`INSERT INTO hollowgate_vtt.character_drafts(id,campaign_id,owner_id,name,sheet_data,status,available_for_players)
   VALUES($1,$2,$3,'Mara',$4::jsonb,'active',false)`,[character,campaign,gm,
   JSON.stringify({style:'Jock',ambiti:{Fisico:2},notes:'GM-only',secrets:'hidden',
    coverFrameAssetId:asset})]);
  await db.query("INSERT INTO hollowgate_vtt.character_portraits VALUES($1,'image/png',decode('89504e47','hex'))",[character]);
  for(const a of [asset,hiddenAsset])
   await db.query("INSERT INTO hollowgate_vtt.visual_assets(id,campaign_id,name,asset_type,thumbnail_mime,thumbnail_data) VALUES($1,$2,'Asset','frame','image/png',decode('01','hex'))",[a,campaign]);
  const visible={name:'Visible',visibleToPlayers:true,description:'Public',
   notes:'GM note',secrets:'Hidden',portraitFrameAssetId:asset};
  await db.query("INSERT INTO hollowgate_vtt.narrative_content_documents VALUES($1,$2,'npcs',$3::jsonb)",[npc,campaign,JSON.stringify(visible)]);
  await db.query("INSERT INTO hollowgate_vtt.narrative_content_documents VALUES($1,$2,'monsters',$3::jsonb)",
   [monster,campaign,JSON.stringify({...visible,visibleToPlayers:false,portraitFrameAssetId:hiddenAsset})]);
  const pg=await db.query('SELECT * FROM hollowgate_vtt.list_member_player_character_sheets($1,$2)',[player,campaign]);
  assert.equal(pg.rows.length,1,'unavailable but active PG is visible');
  assert.equal(pg.rows[0].sheet_data.ambiti.Fisico,2);
  assert.equal(pg.rows[0].sheet_data.notes,undefined);
  assert.equal(pg.rows[0].sheet_data.secrets,undefined);
  assert.equal((await db.query('SELECT sheet_data FROM hollowgate_vtt.list_claimable_characters($1,$2)',[player,campaign])).rows.length,0,
   'unavailable PG is not claimable');
  await db.query('UPDATE hollowgate_vtt.character_drafts SET available_for_players=true WHERE id=$1',[character]);
  assert.equal((await db.query('SELECT sheet_data FROM hollowgate_vtt.list_claimable_characters($1,$2)',[player,campaign])).rows[0].sheet_data.notes,undefined);
  await db.query('INSERT INTO hollowgate_vtt.character_player_assignments VALUES($1,$2,$3)',[character,campaign,player]);
  assert.equal((await db.query('SELECT sheet_data FROM hollowgate_vtt.list_assigned_player_character_sheets($1,$2)',[player,campaign])).rows[0].sheet_data.notes,undefined);
  const npcs=await db.query("SELECT * FROM hollowgate_vtt.list_member_visible_narrative_sheets($1,$2,'npcs')",[player,campaign]);
  assert.equal(npcs.rows[0].payload.notes,undefined);
  assert.equal(npcs.rows[0].payload.description,'Public');
  assert.equal((await db.query("SELECT * FROM hollowgate_vtt.list_member_visible_narrative_sheets($1,$2,'monsters')",[player,campaign])).rows.length,0);
  assert.deepEqual((await db.query('SELECT id FROM hollowgate_vtt.list_member_sheet_asset_ids($1,$2)',[player,campaign])).rows,[{id:asset}]);
  assert.equal((await db.query('SELECT hollowgate_vtt.player_visual_asset_referenced($1,$2,$3) AS ok',[player,campaign,hiddenAsset])).rows[0].ok,false);
  assert.equal((await db.query('SELECT hollowgate_vtt.player_visual_asset_referenced($1,$2,$3) AS ok',[player,campaign,asset])).rows[0].ok,true);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.read_authorized_character_portrait($1,$2,$3)',[player,campaign,character])).rows.length,1);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.read_claimed_player_character_sheet($1,$2,$3)',[player,campaign,character])).rows.length,0);
  await db.query('INSERT INTO hollowgate_vtt.character_claims VALUES($1,$2,$3)',[character,campaign,player]);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.read_claimed_player_character_sheet($1,$2,$3)',[player,campaign,character])).rows[0].sheet_data.notes,undefined);
  const incoming={style:'Nerd',viaggio:'Campione',ambiti:{Fisico:3},abilita:{},
   tratti:[],equipment:[],notes:'FORGED',secrets:'FORGED',unexpected:'FORGED'};
  assert.equal((await db.query('SELECT hollowgate_vtt.save_claimed_character_sheet($1,$2,$3,$4,$5::jsonb) AS id',
   [player,campaign,character,'Updated',JSON.stringify(incoming)])).rows[0].id,character);
  const stored=(await db.query('SELECT sheet_data FROM hollowgate_vtt.character_drafts WHERE id=$1',[character])).rows[0].sheet_data;
  assert.equal(stored.style,'Nerd');
  assert.equal(stored.notes,'GM-only');
  assert.equal(stored.secrets,'hidden');
  assert.equal(stored.unexpected,undefined);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_member_player_character_sheets($1,$2)',[outsider,campaign])).rows.length,0);
  await db.query("UPDATE hollowgate_vtt.narrative_content_documents SET payload=jsonb_set(payload,'{visibleToPlayers}','false'::jsonb) WHERE id=$1",[npc]);
  assert.equal((await db.query("SELECT * FROM hollowgate_vtt.list_member_visible_narrative_sheets($1,$2,'npcs')",[player,campaign])).rows.length,0);
  await db.query("UPDATE hollowgate_vtt.character_drafts SET status='archived' WHERE id=$1",[character]);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_member_player_character_sheets($1,$2)',[player,campaign])).rows.length,0);
  assert.equal((await db.query('SELECT hollowgate_vtt.player_visual_asset_referenced($1,$2,$3) AS ok',[player,campaign,asset])).rows[0].ok,false);
  await db.query("UPDATE hollowgate_vtt.character_drafts SET status='active' WHERE id=$1",[character]);
  await db.query("UPDATE hollowgate_vtt.campaign_members SET status='revoked' WHERE user_id=$1",[player]);
  for(const fn of ['list_member_player_character_sheets','list_member_sheet_asset_ids'])
   assert.equal((await db.query(`SELECT * FROM hollowgate_vtt.${fn}($1,$2)`,[player,campaign])).rows.length,0,fn);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.read_claimed_player_character_sheet($1,$2,$3)',[player,campaign,character])).rows.length,0);
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.read_authorized_character_portrait($1,$2,$3)',[player,campaign,character])).rows.length,0);
 }finally{await db.close();}
});
