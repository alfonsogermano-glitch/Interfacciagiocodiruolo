// Optional isolated PostgreSQL/WASM rehearsal. No network, VPS or production DB.
// HG_PGLITE_MODULE points to an externally installed @electric-sql/pglite ESM file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const migration=readFileSync(new URL('../sql/041_vtt_campaign_trash_empty.sql',import.meta.url),'utf8');
const actor='10000000-0000-4000-8000-000000000001';
const other='10000000-0000-4000-8000-000000000002';
const campaign='20000000-0000-4000-8000-000000000001';
const foreign='20000000-0000-4000-8000-000000000002';
const uuid=n=>'30000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('trash SQL authorizes owner, deletes archived trees atomically and preserves active/foreign/media data',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`
   CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth;
   CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id));
   CREATE TABLE hollowgate_vtt.campaign_note_folders(id uuid PRIMARY KEY,campaign_id uuid REFERENCES hollowgate_vtt.campaigns(id),
    parent_folder_id uuid REFERENCES hollowgate_vtt.campaign_note_folders(id) ON DELETE RESTRICT,status text,name text);
   CREATE TABLE hollowgate_vtt.campaign_notes(id uuid PRIMARY KEY,campaign_id uuid REFERENCES hollowgate_vtt.campaigns(id),
    parent_note_id uuid REFERENCES hollowgate_vtt.campaign_notes(id) ON DELETE RESTRICT,
    folder_id uuid REFERENCES hollowgate_vtt.campaign_note_folders(id) ON DELETE RESTRICT,
    status text,title text,content_rich jsonb);
   CREATE TABLE hollowgate_vtt.visual_assets(id uuid PRIMARY KEY,source_data bytea);
   GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;
  `);
  await db.exec(migration);
  await db.query('INSERT INTO hollowgate_auth.users VALUES($1,\'active\',now()),($2,\'active\',now())',[actor,other]);
  await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$3),($2,$4)',[campaign,foreign,actor,other]);
  const folder=async(n,c,status,parent=null)=>db.query(
   'INSERT INTO hollowgate_vtt.campaign_note_folders VALUES($1,$2,$3,$4,\'Folder\')',[uuid(n),c,parent,status]);
  const note=async(n,c,status,parent=null,f=null)=>db.query(
   'INSERT INTO hollowgate_vtt.campaign_notes VALUES($1,$2,$3,$4,$5,\'Kept title\',\'{"type":"doc"}\')',
   [uuid(n),c,parent,f,status]);
  await folder(1,campaign,'archived');await folder(2,campaign,'archived',uuid(1));
  await folder(3,campaign,'active');await folder(4,foreign,'archived');
  await note(10,campaign,'archived',null,uuid(2));await note(11,campaign,'archived',uuid(10));
  await note(12,campaign,'active',null,uuid(3));await note(13,foreign,'archived',null,uuid(4));
  await db.query("INSERT INTO hollowgate_vtt.visual_assets VALUES($1,decode('abcdef','hex'))",[uuid(99)]);
  const snapshot=async()=>JSON.stringify((await db.query(`SELECT
   (SELECT jsonb_agg(to_jsonb(n) ORDER BY id) FROM hollowgate_vtt.campaign_notes n) AS notes,
   (SELECT jsonb_agg(to_jsonb(f) ORDER BY id) FROM hollowgate_vtt.campaign_note_folders f) AS folders,
   (SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM hollowgate_vtt.visual_assets a) AS assets`)).rows);
  const initial=await snapshot();
  const empty=(a,c)=>db.query('SELECT * FROM hollowgate_vtt.empty_owned_campaign_trash($1,$2)',[a,c]);
  assert.deepEqual((await empty(other,campaign)).rows,[]);
  assert.equal(await snapshot(),initial);
  await db.query("UPDATE hollowgate_auth.users SET status='disabled' WHERE id=$1",[actor]);
  assert.deepEqual((await empty(actor,campaign)).rows,[]);
  await db.query("UPDATE hollowgate_auth.users SET status='active' WHERE id=$1",[actor]);
  await note(14,campaign,'active',uuid(10));
  const unsafe=await snapshot();
  assert.deepEqual((await empty(actor,campaign)).rows,[]);
  assert.equal(await snapshot(),unsafe,'Unsafe dependencies must cause no partial delete');
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[uuid(14)]);
  await note(15,campaign,'active',null,uuid(1));
  assert.deepEqual((await empty(actor,campaign)).rows,[],'Active notes in archived folders block emptying');
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[uuid(15)]);
  await folder(5,campaign,'active',uuid(1));
  assert.deepEqual((await empty(actor,campaign)).rows,[],'Active descendant folders block emptying');
  await db.query('DELETE FROM hollowgate_vtt.campaign_note_folders WHERE id=$1',[uuid(5)]);
  await note(16,foreign,'archived',null,uuid(1));
  assert.deepEqual((await empty(actor,campaign)).rows,[],'Cross-campaign references are never forcibly detached');
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[uuid(16)]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  assert.deepEqual((await empty(actor,campaign)).rows,[{notes_deleted:2,folders_deleted:2}]);
  assert.deepEqual((await empty(actor,campaign)).rows,[{notes_deleted:0,folders_deleted:0}]);
  await assert.rejects(()=>db.query('DELETE FROM hollowgate_vtt.campaign_notes'));
  await db.exec('RESET ROLE');
  assert.deepEqual((await db.query('SELECT id,title,content_rich FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows,
   [{id:uuid(12),title:'Kept title',content_rich:{type:'doc'}},{id:uuid(13),title:'Kept title',content_rich:{type:'doc'}}]);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.visual_assets')).rows[0].n,1);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.campaign_note_folders')).rows[0].n,2);
 }finally{await db.close();}
});
