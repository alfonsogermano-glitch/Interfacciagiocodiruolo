import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('branding sources retain original and crop atomically without deleting assets',async()=>{
 const db=new PGlite();
 const id=n=>`a1080000-0000-4000-8000-${String(n).padStart(12,'0')}`;
 const [owner,outsider,campaign,other,source,crop,foreign]=[1,2,3,4,5,6,7].map(id);
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;CREATE SCHEMA hollowgate_auth;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid,logo_asset_id uuid,cover_asset_id uuid,updated_at timestamptz);
   CREATE TABLE hollowgate_vtt.visual_assets(id uuid,campaign_id uuid,PRIMARY KEY(id,campaign_id));
   INSERT INTO hollowgate_auth.users VALUES('${owner}','active',now()),('${outsider}','active',now());
   INSERT INTO hollowgate_vtt.campaigns(id,owner_id) VALUES('${campaign}','${owner}'),('${other}','${outsider}');
   INSERT INTO hollowgate_vtt.visual_assets VALUES('${source}','${campaign}'),('${crop}','${campaign}'),('${foreign}','${other}');`);
  await db.exec(readFileSync(new URL('../sql/064_vtt_campaign_branding_sources.sql',import.meta.url),'utf8'));
  const area={x:0,y:20,width:100,height:30};
  const save=async(user=owner,src=source,a=area)=>(await db.query(
   'SELECT hollowgate_vtt.save_owned_campaign_branding_source($1,$2,$3,$4,$5,$6) AS saved',
   [user,campaign,'cover',src,crop,a])).rows[0].saved;
  assert.equal(await save(outsider),false);
  assert.equal(await save(owner,foreign),false);
  assert.equal(await save(owner,source,{...area,width:120}),false);
  assert.equal(await save(),true);
  const read=user=>db.query('SELECT * FROM hollowgate_vtt.read_owned_campaign_branding_source($1,$2,$3)',[user,campaign,'cover']);
  assert.deepEqual((await read(owner)).rows,[{source_asset_id:source,crop_asset_id:crop,crop_area:area}]);
  assert.deepEqual((await read(outsider)).rows,[]);
  assert.equal(await save(),true);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.visual_assets')).rows[0].n,3);
  await db.exec(`CREATE FUNCTION hollowgate_vtt.visual_asset_owner_authorized(u uuid,c uuid) RETURNS boolean
   LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=c AND owner_id=u) $$;
   CREATE TABLE hollowgate_vtt.test_collection_refs(campaign_id uuid,payload jsonb);
   INSERT INTO hollowgate_vtt.test_collection_refs VALUES('${campaign}',
    '{"portraitAssetId":"${source}","description":"keep ${source} as text","nested":["/vtt/campaigns/${campaign}/visual-assets/${source}/content"]}');`);
  await db.exec(readFileSync(new URL('../sql/065_vtt_visual_asset_collection_delete.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../sql/066_vtt_visual_asset_usage_batch.sql',import.meta.url),'utf8'));
  const usage=(await db.query('SELECT hollowgate_vtt.visual_asset_collection_usage($1,$2,$3) AS usage',
   [owner,campaign,source])).rows[0].usage;
  assert.ok(usage.includes('Sorgente copertina campagna'));
  assert.ok(usage.some(x=>x.includes('test_collection_refs')));
  // The batch scan must agree with the per-asset check it replaces.
  const batch=(await db.query('SELECT usage FROM hollowgate_vtt.visual_asset_collection_usage_all($1,$2) WHERE asset_id=$3',
   [owner,campaign,source])).rows[0].usage;
  assert.deepEqual([...new Set(batch)].sort(),[...new Set(usage)].sort());
  const confirmation=(await db.query('SELECT md5(array_to_json(ARRAY(SELECT DISTINCT unnest(hollowgate_vtt.visual_asset_collection_usage($1,$2,$3)) ORDER BY 1))::text) AS token',
   [owner,campaign,source])).rows[0].token;
  assert.equal((await db.query('SELECT hollowgate_vtt.delete_collection_visual_asset($1,$2,$3,$4) AS id',
   [outsider,campaign,source,confirmation])).rows[0].id,null);
  await assert.rejects(db.query('SELECT hollowgate_vtt.delete_collection_visual_asset($1,$2,$3,$4)',
   [owner,campaign,source,'bad']),e=>e.code==='40001');
  await db.exec('GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;SET ROLE hollowgate_api_runtime');
  assert.equal((await db.query('SELECT hollowgate_vtt.delete_collection_visual_asset($1,$2,$3,$4) AS id',
   [owner,campaign,source,confirmation])).rows[0].id,source);
  await db.exec('RESET ROLE');
  const payload=(await db.query('SELECT payload FROM hollowgate_vtt.test_collection_refs')).rows[0].payload;
  assert.equal(payload.portraitAssetId,null);
  assert.deepEqual(payload.nested,[null]);
  assert.equal(payload.description,`keep ${source} as text`);
  assert.equal((await db.query('SELECT cover_asset_id FROM hollowgate_vtt.campaigns WHERE id=$1',[campaign])).rows[0].cover_asset_id,null);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM hollowgate_vtt.visual_assets')).rows[0].n,2);
  await db.exec(`UPDATE hollowgate_vtt.campaigns SET cover_asset_id=NULL WHERE id='${campaign}'`);
  assert.deepEqual((await read(owner)).rows,[]);
 }finally{await db.close();}
});
