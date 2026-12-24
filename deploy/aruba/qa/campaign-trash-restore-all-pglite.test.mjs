import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const sql=readFileSync(new URL('../sql/042_vtt_campaign_trash_restore_all.sql',import.meta.url),'utf8');
const actor='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
const campaign='20000000-0000-4000-8000-000000000001',foreign='20000000-0000-4000-8000-000000000002';
const id=n=>'30000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('restore-all preserves authors/documents/hierarchy, rejects corruption, is owner-only and idempotent',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`
   CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id));
   CREATE TABLE hollowgate_vtt.campaign_note_folders(id uuid PRIMARY KEY,campaign_id uuid REFERENCES hollowgate_vtt.campaigns(id),
    parent_folder_id uuid REFERENCES hollowgate_vtt.campaign_note_folders(id) ON DELETE RESTRICT,
    status text,scope text DEFAULT 'shared',name text DEFAULT 'Folder',updated_at timestamptz DEFAULT now());
   CREATE TABLE hollowgate_vtt.campaign_notes(id uuid PRIMARY KEY,campaign_id uuid REFERENCES hollowgate_vtt.campaigns(id),
    parent_note_id uuid REFERENCES hollowgate_vtt.campaign_notes(id) ON DELETE RESTRICT,
    folder_id uuid REFERENCES hollowgate_vtt.campaign_note_folders(id) ON DELETE RESTRICT,
    status text,scope text DEFAULT 'shared',title text DEFAULT 'Original',content_rich jsonb DEFAULT '{"type":"doc"}',
    creator_id uuid,visibility text DEFAULT 'all',updated_at timestamptz DEFAULT now());
   CREATE TABLE hollowgate_vtt.visual_assets(id uuid PRIMARY KEY,source_data bytea);
   GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;
  `);
  await db.exec(sql);
  await db.query("INSERT INTO hollowgate_auth.users VALUES($1,'active',now()),($2,'active',now())",[actor,other]);
  await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$3),($2,$4)',[campaign,foreign,actor,other]);
  const folder=(n,c,status,parent=null)=>db.query(
   'INSERT INTO hollowgate_vtt.campaign_note_folders(id,campaign_id,status,parent_folder_id) VALUES($1,$2,$3,$4)',[id(n),c,status,parent]);
  const note=(n,c,status,parent=null,f=null)=>db.query(
   'INSERT INTO hollowgate_vtt.campaign_notes(id,campaign_id,status,parent_note_id,folder_id,creator_id) VALUES($1,$2,$3,$4,$5,$6)',
   [id(n),c,status,parent,f,other]);
  await folder(1,campaign,'archived');await folder(2,campaign,'archived',id(1));await folder(3,campaign,'active');
  await folder(4,foreign,'archived');
  await note(10,campaign,'archived',null,id(2));await note(11,campaign,'archived',id(10));
  await note(12,campaign,'active',null,id(3));await note(13,foreign,'archived');
  await note(14,campaign,'archived',null,id(4)); // invalid folder is safely detached on restoration
  const restore=(a,c)=>db.query('SELECT * FROM hollowgate_vtt.restore_all_owned_campaign_trash($1,$2)',[a,c]);
  const original=JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows);
  assert.deepEqual((await restore(other,campaign)).rows,[]);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows),original);
  await note(15,campaign,'archived',id(13));
  assert.deepEqual((await restore(actor,campaign)).rows,[],'Unrelated parent must not be resurrected');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM hollowgate_vtt.campaign_note_folders WHERE campaign_id=$1 AND status='archived'",[campaign])).rows[0].n,2);
  await db.query('DELETE FROM hollowgate_vtt.campaign_notes WHERE id=$1',[id(15)]);
  await folder(5,campaign,'archived');await folder(6,campaign,'archived',id(5));
  await db.query('UPDATE hollowgate_vtt.campaign_note_folders SET parent_folder_id=$2 WHERE id=$1',[id(5),id(6)]);
  assert.deepEqual((await restore(actor,campaign)).rows,[],'Cyclic archived folder graph must fail atomically');
  await db.query('UPDATE hollowgate_vtt.campaign_note_folders SET parent_folder_id=NULL WHERE id=$1',[id(5)]);
  await db.query('DELETE FROM hollowgate_vtt.campaign_note_folders WHERE id IN($1,$2)',[id(5),id(6)]);
  const rehearsal=readFileSync(new URL('./campaign-trash-restore-all-clone.sql',import.meta.url),'utf8')
   .replace(/^\\set.*$/mg,'');
  await db.exec(rehearsal);
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows),original,
   'The production-clone smoke rehearsal must roll back every restoration');
  await db.exec('SET ROLE hollowgate_api_runtime');
  assert.deepEqual((await restore(actor,campaign)).rows,[{notes_restored:3,folders_restored:2}]);
  assert.deepEqual((await restore(actor,campaign)).rows,[{notes_restored:0,folders_restored:0}]);
  await assert.rejects(()=>db.query('UPDATE hollowgate_vtt.campaign_notes SET title=\'forged\''));
  await db.exec('RESET ROLE');
  const rows=(await db.query('SELECT id,status,visibility,creator_id,content_rich,parent_note_id,folder_id FROM hollowgate_vtt.campaign_notes ORDER BY id')).rows;
  assert.equal(rows.length,5);
  for(const n of rows.filter(n=>[id(10),id(11),id(14)].includes(n.id))){
   assert.equal(n.status,'active');assert.equal(n.visibility,'private');assert.equal(n.creator_id,other);
   assert.deepEqual(n.content_rich,{type:'doc'});
  }
  assert.equal(rows.find(n=>n.id===id(11)).parent_note_id,id(10));
  assert.equal(rows.find(n=>n.id===id(10)).folder_id,id(2));
  assert.equal(rows.find(n=>n.id===id(14)).folder_id,null);
  assert.equal(rows.find(n=>n.id===id(12)).visibility,'all');
  assert.equal(rows.find(n=>n.id===id(13)).status,'archived');
  const folders=(await db.query('SELECT id,status,parent_folder_id FROM hollowgate_vtt.campaign_note_folders ORDER BY id')).rows;
  assert.equal(folders.find(f=>f.id===id(2)).parent_folder_id,id(1));
  assert.equal(folders.find(f=>f.id===id(4)).status,'archived');
 }finally{await db.close();}
});
