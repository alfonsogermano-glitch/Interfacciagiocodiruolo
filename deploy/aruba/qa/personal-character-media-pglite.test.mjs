import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createPersonalCharacterMediaService} from '../../../apps/aruba-api/src/personal-character-media-service.mjs';
import {configureLogicalCharacterCatalog} from '../../../apps/aruba-api/src/logical-character-catalog-startup.mjs';
test('personal portrait and source work without campaign; CAS, archive and owner isolation',async()=>{
 const db=new PGlite(),dir=new URL('../sql/',import.meta.url);
 const load=name=>db.exec(readFileSync(new URL(name,dir),'utf8'));
 try{
  for(const name of readdirSync(dir).filter(name=>/^\d{3}_.*\.sql$/.test(name)&&
   Number(name.slice(0,3))<=38&&![35,36,37].includes(Number(name.slice(0,3)))).sort())await load(name);
  for(const name of ['chapters/001_chapter_documents.sql','scenes/001_scene_documents.sql',
   'visual-assets/001_visual_assets.sql','narrative/001_narrative_content.sql',
   '039_vtt_logical_character_catalog.sql','049_vtt_personal_character_media.sql',
   '050_vtt_character_wizard_media.sql'])await load(name);
  const owner='e7000000-0000-4000-8000-000000000001',other='e7000000-0000-4000-8000-000000000002';
  for(const [actor,name] of [[owner,'Owner'],[other,'Other']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES($1,$2,$3,'active',now(),'local')",
    [actor,name.toLowerCase()+'@media.invalid',name]);
  const sheet={style:'Jock',viaggio:'Campione',ambiti:{},abilita:{},tratti:[],equipment:[],notes:'private'};
  const doc=(await db.query("SELECT hollowgate_vtt.create_logical_character_catalog_entry($1,'Personal QA','hsc',$2::jsonb) AS doc",
   [owner,JSON.stringify(sheet)])).rows[0].doc;
  const id=doc.id;
  const before=(await db.query('SELECT * FROM hollowgate_vtt.character_drafts WHERE id=$1',[id])).rows[0];
  // PGlite bytea decoding differs from node-postgres Buffer decoding.
  const pool={query:async(...args)=>{
   const result=await db.query(...args);
   return {...result,rows:result.rows.map(row=>({...row,...(row.bytes?{bytes:Buffer.from(row.bytes)}:{})}))};
  }};
  const media=createPersonalCharacterMediaService({pool});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=','base64');
  const body={revision:0,mimeType:'image/png',dataBase64:png.toString('base64')};
  await db.exec('SET ROLE hollowgate_api_runtime');
  const catalog=await configureLogicalCharacterCatalog({flag:'true',logicalCharacters:{},pool});
  assert(catalog.media,'Startup must enable media only when every required grant exists');
  assert.deepEqual((await catalog.read(owner,id)).character.personalMedia,{});
  await assert.rejects(()=>media.read(owner,id,'portrait'),{status:404});
  await assert.rejects(()=>media.save(other,id,'portrait',body),{status:404});
  assert.equal((await media.save(owner,id,'portrait',body)).revision,1);
  assert.equal((await media.read(owner,id,'portrait')).dataBase64,body.dataBase64);
  await assert.rejects(()=>media.read(other,id,'portrait'),{status:404});
  await assert.rejects(()=>media.save(owner,id,'portrait',body),{status:409});
  assert.equal((await media.save(owner,id,'portrait',{...body,revision:1})).revision,2);
  for(const role of ['source','cover']){
   assert.equal((await media.save(owner,id,role,body)).revision,1);
   await assert.rejects(()=>media.read(other,id,role),{status:404});
  }
  await assert.rejects(()=>media.savePortrait(owner,id,{portrait:{...body,revision:0},source:{...body,revision:1}}),{status:409});
  assert.equal((await media.read(owner,id,'source')).revision,1,'Failed crop must roll back source overwrite');
  const bundle=await media.savePortrait(owner,id,{portrait:{...body,revision:2},source:{...body,revision:1}});
  assert.deepEqual(bundle.media,{portrait:3,source:2});
  assert.deepEqual((await catalog.read(owner,id)).character.personalMedia,{portrait:3,source:2,cover:1});
  assert.equal(catalog.media.wizardEnabled,true);
  const wizard={name:'Wizard image QA',ruleset:'hsc',sheetData:sheet,
   requestId:'e7000000-0000-4000-8000-000000000003',media:{portrait:body,source:body,cover:body}};
  const wizardSaved=await media.saveWizard(owner,null,wizard);
  assert.equal(wizardSaved.character.campaignId,null);
  assert.deepEqual(wizardSaved.character.personalMedia,{portrait:1,source:1,cover:1});
  assert.equal((await media.saveWizard(owner,null,wizard)).character.id,wizardSaved.character.id,'Retry must not create another PG');
  await assert.rejects(()=>media.saveWizard(owner,null,{...wizard,name:'Changed retry'}),{status:409});
  const failedRequest='e7000000-0000-4000-8000-000000000004';
  await assert.rejects(()=>media.saveWizard(owner,null,{...wizard,requestId:failedRequest,
   media:{portrait:{...body,revision:7},cover:body}}),{status:409});
  // Even a later image failure must roll back a successful sheet UPDATE.
  await assert.rejects(()=>media.saveWizard(owner,wizardSaved.character.id,{...wizard,requestId:failedRequest,
   revision:1,name:'Must roll back',media:{portrait:{...body,revision:8}}}),{status:409});
  assert.equal((await catalog.read(owner,wizardSaved.character.id)).character.name,'Wizard image QA');
  const edited=await media.saveWizard(owner,wizardSaved.character.id,{...wizard,requestId:failedRequest,
   revision:1,name:'Edited wizard',media:{portrait:{...body,revision:1}}});
  assert.equal(edited.character.revision,2);
  assert.equal(edited.character.personalMedia.portrait,2);
  await assert.rejects(()=>media.saveWizard(other,wizardSaved.character.id,{...wizard,requestId:failedRequest,
   revision:2,media:{portrait:{...body,revision:2}}}),{status:404});
  await assert.rejects(()=>media.save(owner,id,'portrait',{...body,mimeType:'image/jpeg'}),{status:400});
  await assert.rejects(()=>media.save(owner,id,'portrait',{...body,ownerId:other}),{status:400});
  await assert.rejects(()=>media.save(owner,id,'portrait',{...body,dataBase64:Buffer.alloc(524289).toString('base64')}),{status:400});
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.personal_character_media'),/permission denied/);
  await db.exec('RESET ROLE');
  assert.equal(Number((await db.query("SELECT count(*) AS n FROM hollowgate_vtt.character_drafts WHERE name='Wizard image QA'")).rows[0].n),0);
  assert.equal(Number((await db.query("SELECT count(*) AS n FROM hollowgate_vtt.character_drafts WHERE name='Must roll back'")).rows[0].n),0);
  assert.equal(Number((await db.query("SELECT count(*) AS n FROM hollowgate_vtt.character_wizard_requests WHERE actor_id=$1",[owner])).rows[0].n),2);
  assert.deepEqual((await db.query('SELECT * FROM hollowgate_vtt.character_drafts WHERE id=$1',[id])).rows[0],before,
   'Images must not change campaign, sheet revision, Note or ownership');
  await db.query("UPDATE hollowgate_vtt.character_drafts SET status='archived' WHERE id=$1",[id]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  await assert.rejects(()=>media.read(owner,id,'portrait'),{status:404});
  await assert.rejects(()=>media.save(owner,id,'portrait',{...body,revision:3}),{status:404});
 }finally{await db.close();}
});
