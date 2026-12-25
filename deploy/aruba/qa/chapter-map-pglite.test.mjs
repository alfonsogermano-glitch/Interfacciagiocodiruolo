import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const id=n=>'b1000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),other=id(3),campaign=id(4),chapter=id(5),foreign=id(6);
test('chapter map stays private, owner-written and scoped to the referenced document',async()=>{
 const db=new PGlite();
 try{
  await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;');
  await db.exec(readFileSync(new URL('../sql/001_auth_foundation.sql',import.meta.url),'utf8'));
  await db.exec(`CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id));
   CREATE FUNCTION hollowgate_vtt.campaign_member_role(p_actor uuid,p_campaign uuid)
   RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN p_actor='${gm}'::uuid AND p_campaign='${campaign}'::uuid
   THEN 'gm' WHEN p_actor='${player}'::uuid AND p_campaign='${campaign}'::uuid THEN 'player' END $$;`);
  for(const [actor,name] of [[gm,'gm'],[player,'player'],[other,'other']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",
    [actor,name+'@example.invalid',name]);
  await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[campaign,gm]);
  await db.exec(readFileSync(new URL('../sql/chapters/001_chapter_documents.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../sql/chapters/002_chapter_map_images.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../sql/chapters/003_chapter_map_draft.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../sql/chapters/004_chapter_map_cleanup.sql',import.meta.url),'utf8'));
  const doc={id:chapter,campaignId:campaign,title:'Synthetic',mapUrl:null,mapMetadata:{}};
  await db.query('SELECT hollowgate_vtt.save_owned_chapter_document($1,$2,$3,$4::jsonb)',
   [gm,campaign,chapter,JSON.stringify(doc)]);
  const bytes=Buffer.from('synthetic-webp-bytes'),digest=Buffer.alloc(32,7);
  const save=(actor,c=campaign,ch=chapter)=>db.query(
   'SELECT hollowgate_vtt.save_owned_chapter_map($1,$2,$3,$4,$5,$6,$7,$8) AS doc',
   [actor,c,ch,'synthetic.webp',1,1,bytes,digest]);
  assert.equal((await save(player)).rows[0].doc,null);
  assert.equal((await save(gm,campaign,foreign)).rows[0].doc,null);
  const uploaded=(await save(gm)).rows[0].doc;
  assert.equal(uploaded.mapUrl,
   `/vtt/campaigns/${campaign}/chapter-maps/${chapter}/content`);
  const read=actor=>db.query('SELECT * FROM hollowgate_vtt.read_member_chapter_map($1,$2,$3)',
   [actor,campaign,chapter]);
  // Upload is a draft: the stored Chapter document must remain unchanged.
  assert.equal((await read(gm)).rows.length,0);
  assert.equal((await read(player)).rows.length,0);
  // Save persists the Chapter document with the selected map URL.
  await db.query('SELECT hollowgate_vtt.save_owned_chapter_document($1,$2,$3,$4::jsonb)',
   [gm,campaign,chapter,JSON.stringify(uploaded)]);
  assert.equal((await read(player)).rows.length,1);
  assert.equal((await read(other)).rows.length,0);
  // Saving the Chapter without its private map URL deletes the stored bytes.
  await db.query('SELECT hollowgate_vtt.save_owned_chapter_document($1,$2,$3,$4::jsonb)',
   [gm,campaign,chapter,JSON.stringify({...uploaded,mapUrl:null,mapMetadata:{}})]);
  assert.equal((await read(player)).rows.length,0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.chapter_map_images')).rows[0].n,0);
  assert.equal((await db.query("SELECT has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.chapter_map_images','SELECT') AS allowed")).rows[0].allowed,false);
 }finally{await db.close();}
});
