import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const id=n=>'d1000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),other=id(3),campaign=id(4),foreign=id(5),target=id(6);
const png=Buffer.from('89504e470d0a1a0a0000000d49484452','hex');
const readSql=name=>readFileSync(new URL('../sql/'+name,import.meta.url),'utf8');

async function base(){
 const db=new PGlite();
 await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;');
 await db.exec(`CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
  CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id),ruleset text);
  CREATE TABLE hollowgate_vtt.narrative_content_documents(
   id uuid NOT NULL,campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
   kind text NOT NULL CHECK(kind IN ('npcs','monsters','clues','events')),
   payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
   PRIMARY KEY(id,campaign_id,kind));
  CREATE TABLE hollowgate_vtt.narrative_entity_notes(
   id uuid PRIMARY KEY DEFAULT gen_random_uuid(),campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE RESTRICT,
   kind text NOT NULL,entity_id uuid NOT NULL,owner_id uuid NOT NULL REFERENCES hollowgate_auth.users(id),
   parent_note_id uuid REFERENCES hollowgate_vtt.narrative_entity_notes(id),
   tab_name text NOT NULL,content text NOT NULL DEFAULT '',content_rich jsonb,
   position integer NOT NULL DEFAULT 0,hidden boolean NOT NULL DEFAULT false,
   visibility text NOT NULL DEFAULT 'all',tab_order jsonb,status text NOT NULL DEFAULT 'active',
   created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE hollowgate_vtt.visual_assets(
   id uuid NOT NULL,campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
   name text NOT NULL,asset_type text NOT NULL,source_mime text NOT NULL,source_data bytea NOT NULL,
   thumbnail_mime text NOT NULL,thumbnail_data bytea NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
   PRIMARY KEY(id,campaign_id));
  CREATE TABLE hollowgate_vtt.catalog_entities(
   kind text NOT NULL,id uuid NOT NULL DEFAULT gen_random_uuid(),
   owner_id uuid NOT NULL REFERENCES hollowgate_auth.users(id),campaign_id uuid,
   name text NOT NULL,ruleset text,data jsonb NOT NULL CHECK(jsonb_typeof(data)='object' AND octet_length(data::text)<=100000),
   revision integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
   PRIMARY KEY(kind,id),
   CHECK(NOT data ?| ARRAY['id','kind','name','ruleset','ownerId','ownerProfileId','campaignId','campaign_id',
    'revision','createdAt','updatedAt','status','sourceRecord','sourceCampaignId','availableForPlayers',
    'claimableOrigin','originalOwnerProfileId','chapterId','sceneId','environmentId','mapLocationId','folderId',
    'portraitImageUrl','portraitSourceImageUrl','coverImageUrl','imageUrl','portraitAssetId','portraitFrameAssetId','coverFrameAssetId']));
  CREATE TABLE hollowgate_vtt.catalog_entity_media(
   kind text NOT NULL,entity_id uuid NOT NULL,role text NOT NULL,mime_type text NOT NULL,bytes bytea NOT NULL,
   updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(kind,entity_id,role));
  CREATE TABLE hollowgate_vtt.catalog_entity_notes(
   id uuid PRIMARY KEY,kind text NOT NULL,entity_id uuid NOT NULL,parent_note_id uuid,created_by uuid NOT NULL,
   tab_name text NOT NULL,content text NOT NULL DEFAULT '',content_rich jsonb,position integer NOT NULL DEFAULT 0,
   hidden boolean NOT NULL DEFAULT false,visibility text NOT NULL DEFAULT 'all',tab_order jsonb,
   status text NOT NULL DEFAULT 'active',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
  CREATE FUNCTION hollowgate_vtt.narrative_content_owner_authorized(p_owner uuid,p_campaign uuid)
   RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
    SELECT EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns c JOIN hollowgate_auth.users u ON u.id=c.owner_id
     WHERE c.id=p_campaign AND c.owner_id=p_owner AND u.status='active' AND u.email_verified_at IS NOT NULL) $$;`);
 for(const actor of [gm,player,other])
  await db.query("INSERT INTO hollowgate_auth.users VALUES($1,'active',now())",[actor]);
 await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'hsc')",[campaign,gm]);
 await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'hsc')",[foreign,other]);
 await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'hsc')",[target,gm]);
 return db;
}

test('087 entity folders nest, assign and delete narrative content on cascade',async()=>{
 const db=await base();
 try{
  await db.exec(readSql('087_vtt_narrative_folders_and_actions.sql'));
  const item=id(10),note=id(11);
  await db.query("INSERT INTO hollowgate_vtt.narrative_content_documents VALUES($1,$2,'npcs',$3::jsonb)",
   [item,campaign,JSON.stringify({id:item,campaignId:campaign,name:'Mara',ruleset:'hsc'})]);
  await db.query("INSERT INTO hollowgate_vtt.narrative_entity_notes(id,campaign_id,kind,entity_id,owner_id,tab_name) VALUES($1,$2,'npcs',$3,$4,'Segreti')",
   [note,campaign,item,gm]);
  const root=(await db.query('SELECT hollowgate_vtt.create_owned_entity_folder($1,$2,$3,$4,NULL) AS id',[gm,campaign,'npc','Radice'])).rows[0].id;
  assert.match(root,/^[0-9a-f-]{36}$/);
  assert.equal((await db.query('SELECT hollowgate_vtt.update_owned_entity_folder($1,$2,$3,$4,NULL) AS id',[gm,campaign,root,'Rinominata'])).rows[0].id,root);
  const child=(await db.query('SELECT hollowgate_vtt.create_owned_entity_folder($1,$2,$3,$4,$5) AS id',[gm,campaign,'npc','Figlia',root])).rows[0].id;
  assert.match(child,/^[0-9a-f-]{36}$/);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.list_owned_entity_folders($1,$2,$3)',[gm,campaign,'npc'])).rows[0].n,2);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.list_owned_entity_folders($1,$2,$3)',[player,campaign,'npc'])).rows[0].n,0);
  assert.equal((await db.query('SELECT hollowgate_vtt.assign_owned_narrative_folder($1,$2,$3,$4,$5) AS id',[gm,campaign,'npcs',item,root])).rows[0].id,item);
  const link=(await db.query('SELECT folder_id FROM hollowgate_vtt.list_owned_narrative_folder_links($1,$2,$3)',[gm,campaign,'npcs'])).rows;
  assert.equal(link.length,1);assert.equal(link[0].folder_id,root);
  assert.equal((await db.query('SELECT hollowgate_vtt.delete_owned_entity_folder($1,$2,$3,false) AS id',[gm,campaign,root])).rows[0].id,root);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.narrative_content_folder_links')).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.campaign_entity_folders')).rows[0].n,1);
  assert.equal((await db.query('SELECT parent_folder_id FROM hollowgate_vtt.campaign_entity_folders WHERE id=$1',[child])).rows[0].parent_folder_id,null);
  await db.query('SELECT hollowgate_vtt.assign_owned_narrative_folder($1,$2,$3,$4,$5)',[gm,campaign,'npcs',item,child]);
  assert.equal((await db.query('SELECT hollowgate_vtt.delete_owned_entity_folder($1,$2,$3,true) AS id',[gm,campaign,child])).rows[0].id,child);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.narrative_content_documents')).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.narrative_entity_notes')).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.campaign_entity_folders')).rows[0].n,0);
  assert.equal((await db.query('SELECT hollowgate_vtt.create_owned_entity_folder($1,$2,$3,$4,NULL) AS id',[player,campaign,'npc','X'])).rows[0].id,null);
  assert.equal((await db.query('SELECT hollowgate_vtt.assign_owned_narrative_folder($1,$2,$3,$4,NULL) AS id',[gm,campaign,'clues',item])).rows[0].id,null);
 }finally{await db.close();}
});

test('087 copy clones media and strips placement into the target campaign',async()=>{
 const db=await base();
 try{
  await db.exec(readSql('087_vtt_narrative_folders_and_actions.sql'));
  const item=id(30),newId=id(31),asset=id(40),chapter=id(41),folderId=id(42);
  await db.query("INSERT INTO hollowgate_vtt.visual_assets VALUES($1,$2,'Ritratto','other','image/png',$3,'image/png',$4)",
   [asset,campaign,png,png]);
  await db.query("INSERT INTO hollowgate_vtt.campaign_entity_folders(id,campaign_id,entity_type,name) VALUES($1,$2,'npc','Casa')",[folderId,campaign]);
  const payload={id:item,campaignId:campaign,name:'Mara',ruleset:'hsc',chapterId:chapter,environmentId:null,
   folderId,portraitImageUrl:`/vtt/campaigns/${campaign}/visual-assets/${asset}/content`,portraitAssetId:asset};
  await db.query("INSERT INTO hollowgate_vtt.narrative_content_documents VALUES($1,$2,'npcs',$3::jsonb)",[item,campaign,JSON.stringify(payload)]);
  await db.query('SELECT hollowgate_vtt.assign_owned_narrative_folder($1,$2,$3,$4,$5)',[gm,campaign,'npcs',item,folderId]);
  const copied=(await db.query('SELECT hollowgate_vtt.copy_owned_narrative_content($1,$2,$3,$4,$5,$6) AS id',
   [gm,campaign,'npcs',item,target,newId])).rows[0].id;
  assert.equal(copied,newId);
  const row=(await db.query('SELECT campaign_id,payload FROM hollowgate_vtt.narrative_content_documents WHERE id=$1',[newId])).rows[0];
  assert.equal(row.campaign_id,target);
  assert.equal(row.payload.id,newId);assert.equal(row.payload.campaignId,target);
  assert.equal('chapterId' in row.payload,false);assert.equal('folderId' in row.payload,false);
  const m=row.payload.portraitImageUrl.match(new RegExp('^/vtt/campaigns/'+target+'/visual-assets/([0-9a-f-]{36})/content$'));
  assert.ok(m);assert.notEqual(m[1],asset);assert.equal(row.payload.portraitAssetId,m[1]);
  const cloned=(await db.query('SELECT campaign_id,source_data FROM hollowgate_vtt.visual_assets WHERE id=$1',[m[1]])).rows[0];
  assert.equal(cloned.campaign_id,target);assert.deepEqual(Buffer.from(cloned.source_data),png);
  assert.equal((await db.query('SELECT hollowgate_vtt.copy_owned_narrative_content($1,$2,$3,$4,$5,$6) AS id',
   [player,campaign,'npcs',item,target,id(32)])).rows[0].id,null);
  assert.equal((await db.query('SELECT hollowgate_vtt.copy_owned_narrative_content($1,$2,$3,$4,$5,$6) AS id',
   [gm,campaign,'npcs',item,campaign,id(33)])).rows[0].id,null);
 }finally{await db.close();}
});

test('087 unassign moves notes and bounded media to native catalog and delete clears notes',async()=>{
 const db=await base();
 try{
  await db.exec(readSql('087_vtt_narrative_folders_and_actions.sql'));
  const item=id(50),note=id(51),child=id(52),asset=id(60);
  await db.query("INSERT INTO hollowgate_vtt.visual_assets VALUES($1,$2,'Ritratto','other','image/png',$3,'image/png',$4)",
   [asset,campaign,png,png]);
  const payload={id:item,campaignId:campaign,name:'Ombra',ruleset:'hsc',hiddenSecret:true,
   chapterId:id(61),folderId:id(62),portraitImageUrl:`/vtt/campaigns/${campaign}/visual-assets/${asset}/content`};
  await db.query("INSERT INTO hollowgate_vtt.narrative_content_documents VALUES($1,$2,'monsters',$3::jsonb)",[item,campaign,JSON.stringify(payload)]);
  await db.query("INSERT INTO hollowgate_vtt.narrative_entity_notes(id,campaign_id,kind,entity_id,owner_id,tab_name) VALUES($1,$2,'monsters',$3,$4,'Nota')",[note,campaign,item,gm]);
  await db.query("INSERT INTO hollowgate_vtt.narrative_entity_notes(id,campaign_id,kind,entity_id,owner_id,parent_note_id,tab_name) VALUES($1,$2,'monsters',$3,$4,$5,'Sotto')",[child,campaign,item,gm,note]);
  const cat=(await db.query('SELECT hollowgate_vtt.unassign_owned_narrative_content($1,$2,$3,$4) AS id',[gm,campaign,'monsters',item])).rows[0].id;
  assert.ok(cat);
  const entity=(await db.query('SELECT * FROM hollowgate_vtt.catalog_entities WHERE id=$1',[cat])).rows[0];
  assert.equal(entity.kind,'monsters');assert.equal(entity.owner_id,gm);assert.equal(entity.campaign_id,null);
  assert.equal(entity.name,'Ombra');assert.equal(entity.data.hiddenSecret,true);
  for(const key of ['id','campaignId','chapterId','folderId','portraitImageUrl'])assert.equal(key in entity.data,false);
  const media=(await db.query('SELECT role,mime_type,bytes FROM hollowgate_vtt.catalog_entity_media WHERE entity_id=$1',[cat])).rows;
  assert.equal(media.length,1);assert.equal(media[0].role,'portrait');assert.deepEqual(Buffer.from(media[0].bytes),png);
  const notes=(await db.query('SELECT id,parent_note_id FROM hollowgate_vtt.catalog_entity_notes WHERE entity_id=$1 ORDER BY id',[cat])).rows;
  assert.equal(notes.length,2);assert.ok(notes.some(n=>n.id===note&&n.parent_note_id===null));
  assert.ok(notes.some(n=>n.id===child&&n.parent_note_id===note));
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.narrative_content_documents')).rows[0].n,0);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.narrative_entity_notes')).rows[0].n,0);
  assert.equal((await db.query('SELECT hollowgate_vtt.unassign_owned_narrative_content($1,$2,$3,$4) AS id',[gm,campaign,'monsters',item])).rows[0].id,null);
  const del=id(70),delNote=id(71);
  await db.query("INSERT INTO hollowgate_vtt.narrative_content_documents VALUES($1,$2,'clues',$3::jsonb)",[del,campaign,JSON.stringify({id:del,campaignId:campaign,title:'X'})]);
  await db.query("INSERT INTO hollowgate_vtt.narrative_entity_notes(id,campaign_id,kind,entity_id,owner_id,tab_name) VALUES($1,$2,'clues',$3,$4,'N')",[delNote,campaign,del,gm]);
  assert.equal((await db.query('SELECT hollowgate_vtt.delete_owned_narrative_content($1,$2,$3,$4) AS id',[gm,campaign,'clues',del])).rows[0].id,del);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.narrative_entity_notes')).rows[0].n,0);
  assert.equal((await db.query("SELECT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.unassign_owned_narrative_content(uuid,uuid,text,uuid)','EXECUTE') AS allowed")).rows[0].allowed,true);
 }finally{await db.close();}
});
