import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const id=n=>'e3100000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),outsider=id(3),campaign=id(4),character=id(5);
const baseSql=readFileSync(new URL('../sql/047_vtt_player_sheet_reads.sql',import.meta.url),'utf8');
const assignedSql=readFileSync(new URL('../sql/052_vtt_assigned_member_player_sheets.sql',import.meta.url),'utf8');

test('player Schede list excludes unassigned natives but keeps claims and projections',async()=>{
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
  await db.exec(baseSql);
  await db.exec(assignedSql);
  for(const user of [gm,player,outsider])
   await db.query("INSERT INTO hollowgate_auth.users VALUES($1,'active',now())",[user]);
  await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[campaign,gm]);
  await db.query("INSERT INTO hollowgate_vtt.campaign_members VALUES($1,$2,'active','player')",[campaign,player]);
  await db.query(`INSERT INTO hollowgate_vtt.character_drafts(id,campaign_id,owner_id,name,sheet_data,status,available_for_players)
   VALUES($1,$2,$3,'Mara',$4::jsonb,'active',false)`,[character,campaign,gm,
   JSON.stringify({style:'Jock',ambiti:{Fisico:2},notes:'GM-only',secrets:'hidden'})]);
  const assigned=()=>db.query('SELECT * FROM hollowgate_vtt.list_assigned_member_player_character_sheets($1,$2)',[player,campaign]);
  const all=()=>db.query('SELECT * FROM hollowgate_vtt.list_member_player_character_sheets($1,$2)',[player,campaign]);
  const claimable=()=>db.query('SELECT * FROM hollowgate_vtt.list_claimable_characters($1,$2)',[player,campaign]);
  assert.equal((await assigned()).rows.length,0,'unassigned native is not a party sheet');
  assert.equal((await all()).rows.length,1,'GM/claim helper still sees the unassigned record');
  assert.equal((await claimable()).rows.length,0,'unavailable record is not claimable');
  await db.query('UPDATE hollowgate_vtt.character_drafts SET available_for_players=true WHERE id=$1',[character]);
  assert.equal((await assigned()).rows.length,0);
  assert.equal((await claimable()).rows.length,1,'claim discovery still sees the unassigned available record');
  await db.query('INSERT INTO hollowgate_vtt.character_player_assignments VALUES($1,$2,$3)',[character,campaign,player]);
  const rows=(await assigned()).rows;
  assert.equal(rows.length,1,'assigned native is a party sheet');
  assert.equal(rows[0].sheet_data.ambiti.Fisico,2);
  assert.equal(rows[0].sheet_data.notes,undefined);
  assert.equal(rows[0].sheet_data.secrets,undefined);
  assert.equal((await claimable()).rows.length,0,'assigned record is not claimable');
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_assigned_member_player_character_sheets($1,$2)',[outsider,campaign])).rows.length,0,
   'outsider sees no assigned sheet');
  await db.query("UPDATE hollowgate_vtt.character_drafts SET status='archived' WHERE id=$1",[character]);
  assert.equal((await assigned()).rows.length,0,'archived record disappears');
  await db.query("UPDATE hollowgate_vtt.character_drafts SET status='active' WHERE id=$1",[character]);
  await db.query("UPDATE hollowgate_vtt.campaign_members SET status='revoked' WHERE user_id=$1",[player]);
  assert.equal((await assigned()).rows.length,0,'revoked member sees no sheet');
 }finally{await db.close();}
});
