import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const id=n=>'e1000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),campaign=id(2),foreign=id(3),chapter=id(4),scene=id(5),location=id(6),foreignLocation=id(7);
const readSql=name=>readFileSync(new URL('../sql/'+name,import.meta.url),'utf8');

async function base(){
 const db=new PGlite();
 await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;');
 await db.exec(`CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
  CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id));
  CREATE TABLE hollowgate_vtt.narrative_content_documents(
   id uuid NOT NULL,campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
   kind text NOT NULL CHECK(kind IN ('npcs','monsters','clues','events')),
   payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
   PRIMARY KEY(id,campaign_id,kind));
  CREATE TABLE hollowgate_vtt.chapter_documents(id uuid NOT NULL,campaign_id uuid NOT NULL,PRIMARY KEY(id,campaign_id));
  CREATE TABLE hollowgate_vtt.scene_documents(id uuid NOT NULL,campaign_id uuid NOT NULL,chapter_id uuid NOT NULL,PRIMARY KEY(id,campaign_id));
  CREATE TABLE hollowgate_vtt.locations(id uuid NOT NULL,campaign_id uuid NOT NULL,kind text,payload jsonb,PRIMARY KEY(id,campaign_id));
  CREATE TABLE hollowgate_vtt.visual_assets(
   id uuid NOT NULL,campaign_id uuid NOT NULL,source_mime text,source_data bytea,PRIMARY KEY(id,campaign_id));
  CREATE FUNCTION hollowgate_vtt.narrative_content_owner_authorized(p_owner uuid,p_campaign uuid)
   RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
    SELECT EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
     WHERE c.id=p_campaign AND c.owner_id=p_owner AND u.status='active' AND u.email_verified_at IS NOT NULL) $$;`);
 for(const actor of [gm])await db.query("INSERT INTO hollowgate_auth.users VALUES($1,'active',now())",[actor]);
 await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[campaign,gm]);
 await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[foreign,gm]);
 await db.query('INSERT INTO hollowgate_vtt.chapter_documents VALUES($1,$2)',[chapter,campaign]);
 await db.query('INSERT INTO hollowgate_vtt.scene_documents VALUES($1,$2,$3)',[scene,campaign,chapter]);
 await db.query("INSERT INTO hollowgate_vtt.locations VALUES($1,$2,'environment',$3::jsonb)",[location,campaign,JSON.stringify({id:location,campaignId:campaign,name:'Sala'})]);
 await db.query("INSERT INTO hollowgate_vtt.locations VALUES($1,$2,'environment',$3::jsonb)",[foreignLocation,foreign,JSON.stringify({id:foreignLocation,campaignId:foreign,name:'Estranea'})]);
 return db;
}

test('088 saves narrative content with validated campaign location and rejects foreign location',async()=>{
 const db=await base();
 try{
  await db.exec(readSql('088_vtt_narrative_environment_placement.sql'));
  for(const kind of ['npcs','clues','events']){
   const item=id(20+(kind==='npcs'?0:kind==='clues'?1:2));
   const payload={id:item,campaignId:campaign,chapterId:chapter,environmentId:location,
    ...(kind==='npcs'?{name:'Mara'}:{title:'Evento',consequences:[],choices:[]})};
   const saved=(await db.query('SELECT hollowgate_vtt.save_owned_narrative_content($1,$2,$3,$4,$5::jsonb) AS id',
    [gm,campaign,kind,item,JSON.stringify(payload)])).rows[0].id;
   assert.equal(saved,item);
   const stored=(await db.query('SELECT payload FROM hollowgate_vtt.narrative_content_documents WHERE id=$1',[item])).rows[0];
   assert.equal(stored.payload.environmentId,location);
   const bad={...payload,id:id(30),environmentId:foreignLocation};
   assert.equal((await db.query('SELECT hollowgate_vtt.save_owned_narrative_content($1,$2,$3,$4,$5::jsonb) AS id',
    [gm,campaign,kind,id(30),JSON.stringify(bad)])).rows[0].id,null);
   const missing={...payload,id:id(31),environmentId:id(99)};
   assert.equal((await db.query('SELECT hollowgate_vtt.save_owned_narrative_content($1,$2,$3,$4,$5::jsonb) AS id',
    [gm,campaign,kind,id(31),JSON.stringify(missing)])).rows[0].id,null);
  }
  const legacy={id:id(40),campaignId:campaign,name:'Con cartella',folderId:id(50)};
  assert.equal((await db.query('SELECT hollowgate_vtt.save_owned_narrative_content($1,$2,$3,$4,$5::jsonb) AS id',
   [gm,campaign,'npcs',id(40),JSON.stringify(legacy)])).rows[0].id,null);
  assert.equal((await db.query("SELECT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.save_owned_narrative_content(uuid,uuid,text,uuid,jsonb)','EXECUTE') AS allowed")).rows[0].allowed,true);
 }finally{await db.close();}
});
