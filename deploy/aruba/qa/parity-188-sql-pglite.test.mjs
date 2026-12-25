import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const readSql=name=>readFileSync(new URL('../sql/'+name,import.meta.url),'utf8');
const id=n=>'f1000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),other=id(2),campaign=id(3),entity=id(4);

async function base(){
 const db=new PGlite();
 await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;');
 await db.exec(`CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
  CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id));
  CREATE TABLE hollowgate_vtt.campaign_documents(
   campaign_id uuid NOT NULL REFERENCES hollowgate_vtt.campaigns(id) ON DELETE CASCADE,
   document_key text NOT NULL CHECK(document_key IN ('map','phases','combat','active-encounter')),
   payload jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(campaign_id,document_key));
  CREATE TABLE hollowgate_vtt.catalog_entities(
   kind text NOT NULL,id uuid NOT NULL,owner_id uuid NOT NULL,campaign_id uuid,status text NOT NULL DEFAULT 'active',
   name text NOT NULL,ruleset text,data jsonb NOT NULL,revision integer NOT NULL DEFAULT 1,
   created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(kind,id));
  CREATE TABLE hollowgate_vtt.catalog_entity_media(
   kind text NOT NULL,entity_id uuid NOT NULL,role text NOT NULL,mime_type text NOT NULL,bytes bytea NOT NULL,
   updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(kind,entity_id,role));
  CREATE FUNCTION hollowgate_vtt.campaign_document_owner_authorized(p_owner uuid,p_campaign uuid)
   RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
    SELECT EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns c WHERE c.id=p_campaign AND c.owner_id=p_owner) $$;
  CREATE FUNCTION hollowgate_vtt.save_owned_campaign_document(p_owner uuid,p_campaign uuid,p_key text,p_payload jsonb)
   RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER AS $$
   BEGIN
    IF NOT hollowgate_vtt.campaign_document_owner_authorized(p_owner,p_campaign) OR p_payload IS NULL
     OR p_key NOT IN('map','phases','combat','active-encounter') THEN RETURN false;END IF;
    INSERT INTO hollowgate_vtt.campaign_documents(campaign_id,document_key,payload) VALUES(p_campaign,p_key,p_payload)
    ON CONFLICT(campaign_id,document_key) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now();
    RETURN true;
   END $$;
  ALTER FUNCTION hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)
   RENAME TO save_owned_campaign_document_before_images_046;
  CREATE FUNCTION hollowgate_vtt.save_owned_campaign_document(p_actor uuid,p_campaign uuid,p_key text,p_doc jsonb)
   RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER AS $$
   BEGIN
    RETURN hollowgate_vtt.save_owned_campaign_document_before_images_046(p_actor,p_campaign,p_key,p_doc);
   END $$;
  CREATE FUNCTION hollowgate_vtt.native_catalog_context_authorized(p_actor uuid,p_campaign uuid)
   RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
    SELECT p_campaign IS NULL OR EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns c WHERE c.id=p_campaign AND c.owner_id=p_actor) $$;
  CREATE FUNCTION hollowgate_vtt.catalog_entity_document(e hollowgate_vtt.catalog_entities)
   RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$
    SELECT jsonb_build_object('kind',e.kind,'id',e.id,'ownerId',e.owner_id,'campaignId',e.campaign_id,
     'status',e.status,'name',e.name,'revision',e.revision,
     'media',coalesce((SELECT jsonb_agg(jsonb_build_object('role',m.role,'mimeType',m.mime_type) ORDER BY m.role)
      FROM hollowgate_vtt.catalog_entity_media m WHERE m.kind=e.kind AND m.entity_id=e.id),'[]'::jsonb)) $$;`);
 await db.query('INSERT INTO hollowgate_auth.users VALUES($1,\'active\',now())',[owner]);
 await db.query('INSERT INTO hollowgate_auth.users VALUES($1,\'active\',now())',[other]);
 await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2)',[campaign,owner]);
 return db;
}

test('089 notes-order document is owner-scoped and other unknown keys remain rejected',async()=>{
 const db=await base();
 try{
  await db.exec(readSql('089_vtt_catalog_media_delete_and_notes_order.sql'));
  const saved=(await db.query('SELECT hollowgate_vtt.save_owned_campaign_document($1,$2,$3,$4::jsonb) AS ok',
   [owner,campaign,'notes-order',JSON.stringify({campaignNotes:[id(10)],gmNotes:[id(11)]})])).rows[0].ok;
  assert.equal(saved,true);
  const row=(await db.query('SELECT payload FROM hollowgate_vtt.campaign_documents WHERE campaign_id=$1 AND document_key=$2',[campaign,'notes-order'])).rows[0];
  assert.deepEqual(row.payload,{campaignNotes:[id(10)],gmNotes:[id(11)]});
  assert.equal((await db.query('SELECT hollowgate_vtt.save_owned_campaign_document($1,$2,$3,$4::jsonb) AS ok',
   [other,campaign,'notes-order','{}'])).rows[0].ok,false);
  assert.equal((await db.query('SELECT hollowgate_vtt.save_owned_campaign_document($1,$2,$3,$4::jsonb) AS ok',
   [owner,campaign,'unknown-key','{}'])).rows[0].ok,false);
  assert.equal((await db.query("SELECT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)','EXECUTE') AS ok")).rows[0].ok,true);
 }finally{await db.close();}
});

test('089 native catalog media delete increments revision and enforces CAS/owner',async()=>{
 const db=await base();
 try{
  await db.exec(readSql('089_vtt_catalog_media_delete_and_notes_order.sql'));
  await db.query("INSERT INTO hollowgate_vtt.catalog_entities(kind,id,owner_id,name,data,revision) VALUES('npcs',$1,$2,'Mara','{}',4)",[entity,owner]);
  for(const role of ['portrait','cover'])await db.query("INSERT INTO hollowgate_vtt.catalog_entity_media VALUES('npcs',$1,$2,'image/png',$3::bytea)",[entity,role,Buffer.from('89504e470d0a1a0a0000','hex')]);
  await assert.rejects(()=>db.query('SELECT hollowgate_vtt.delete_native_catalog_media($1,$2,$3,$4,$5)',
   [owner,'npcs',entity,3,'portrait']),/revision/i);
  assert.equal((await db.query('SELECT hollowgate_vtt.delete_native_catalog_media($1,$2,$3,$4,$5) AS item',
   [other,'npcs',entity,4,'portrait'])).rows[0].item,null);
  const result=(await db.query('SELECT hollowgate_vtt.delete_native_catalog_media($1,$2,$3,$4,$5) AS item',
   [owner,'npcs',entity,4,'portrait'])).rows[0].item;
  assert.equal(result.revision,5);
  assert.deepEqual(result.media.map(m=>m.role),['cover']);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.catalog_entity_media WHERE entity_id=$1',[entity])).rows[0].n,1);
  assert.equal((await db.query("SELECT has_function_privilege('hollowgate_api_runtime','hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)','EXECUTE') AS ok")).rows[0].ok,true);
 }finally{await db.close();}
});
