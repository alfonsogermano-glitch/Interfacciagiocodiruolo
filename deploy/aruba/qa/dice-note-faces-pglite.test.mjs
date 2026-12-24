import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createDiceFaceImageGate} from '../../../apps/aruba-api/src/dice-library-core-gate.mjs';
import {createApp} from '../../../apps/aruba-api/src/app.mjs';
import {createAuthHttpHandler} from '../../../apps/aruba-api/src/auth-http.mjs';
import {createCustomDieService} from '../../../apps/aruba-api/src/custom-die-service.mjs';
import {createDiceLibraryService} from '../../../apps/aruba-api/src/dice-library-service.mjs';
import {createDiceFormulaService} from '../../../apps/aruba-api/src/dice-formula-service.mjs';
import {createCampaignNotesService} from '../../../apps/aruba-api/src/campaign-notes-service.mjs';
import {createCampaignChatService} from '../../../apps/aruba-api/src/campaign-chat-service.mjs';
import {smokeCustomDiceApi} from './custom-dice-api-smoke.mjs';
import {once} from 'node:events';
const id=n=>'bd000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),other=id(3),campaign=id(10);
const sql=name=>readFileSync(new URL('../sql/'+name+'.sql',import.meta.url),'utf8');
test('Note Custom faces: real Note permissions, atomic saves, Undo/trash, private library isolation and shared bytes',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;');
  await db.exec(sql('001_auth_foundation'));
  await db.exec('CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id),name text,ruleset text);');
  for(const name of ['015_vtt_campaign_notes','016_vtt_campaign_members','017_vtt_campaign_note_folders',
   '018_vtt_campaign_note_folders_link','020_vtt_campaign_note_ui_read','021_vtt_campaign_note_member_writes',
   '022_vtt_campaign_note_subtab_permissions','023_vtt_campaign_note_title_order','024_vtt_campaign_note_scope_transitions',
   '041_vtt_campaign_trash_empty','043_vtt_note_author_visibility','044_vtt_gm_note_show_atomic','045_vtt_note_images',
   'chat/001_campaign_chat','dice/001_dice_formulas'])await db.exec(sql(name));
  if(process.env.HG_DICE_COMBINED_SQL){
   await db.exec(readFileSync(process.env.HG_DICE_COMBINED_SQL,'utf8'));
  }else{
   for(const name of ['dice/002_custom_dice_core','dice/003_custom_dice_library_folders',
    'dice/004_custom_dice_face_storage','dice/005_published_dice_faces'])await db.exec(sql(name));
   await assert.rejects(()=>createDiceFaceImageGate({flag:'true',pool:db,core:{}}),/plus 006/);
   await db.exec(sql('dice/006_note_dice_face_references'));
  }
  assert.equal(typeof(await createDiceFaceImageGate({flag:'true',pool:db,core:{}})).images.read,'function');
  for(const [actor,label] of [[gm,'gm'],[player,'player'],[other,'other']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",[actor,label+'@example.invalid',label]);
  await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'QA','hsc')",[campaign,gm]);
  for(const actor of [player,other])await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,actor]);
  const create=async(actor,title,parent=null)=>(await db.query(
   'SELECT hollowgate_vtt.create_member_campaign_note($1,$2,$3,$4,$5) AS id',[actor,campaign,title,parent,parent?null:'shared'])).rows[0].id;
  const root=await create(player,'Private Player Note'),foreign=await create(other,'Other Note'),child=await create(player,'Child',root);
  const upload=(await db.query("SELECT * FROM hollowgate_vtt.upload_member_dice_face($1,$2,$3,'image/webp',1,1,$4)",
   [player,campaign,id(50),Buffer.from('0123456789abcdef')])).rows[0];
  const image=upload.image_id;
  const visual={kind:'image',assetPath:image,publicUrl:`/vtt/campaigns/${campaign}/dice-face-images/${image}/content`};
  const doc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'\u200b',
   marks:[{type:'inlineDice',attrs:{mode:'custom',customDie:{id:id(50),faces:[{index:1,visual}]}}}]}]}]};
  const empty={type:'doc',content:[{type:'paragraph'}]};
  const save=async(actor,note,content,visibility='private',title='QA')=>(await db.query(
   'SELECT hollowgate_vtt.save_member_campaign_note($1,$2,$3,$4,$5::jsonb,0,$6) AS id',
   [actor,campaign,note,title,JSON.stringify(content),visibility])).rows[0].id;
  const read=async actor=>(await db.query('SELECT * FROM hollowgate_vtt.read_member_dice_face($1,$2,$3)',[actor,campaign,image])).rows;
  await db.exec('SET ROLE hollowgate_api_runtime');
  await assert.rejects(()=>save(other,foreign,doc,'all'),/not authorized/);
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.note_dice_face_links'),/permission denied/);
  await assert.rejects(()=>db.query('SELECT hollowgate_vtt.sync_note_dice_faces($1,$2,$3,$4)',[other,campaign,foreign,JSON.stringify(doc)]),/permission denied/);
  assert.equal(await save(player,root,doc),root);
  await db.exec('RESET ROLE');
  // Remove all private-library/lease access: subsequent reads must be granted
  // only by the Note, never accidentally by the uploader's pending lease.
  await db.query('DELETE FROM hollowgate_vtt.dice_face_leases WHERE id=$1',[upload.lease_id]);
  assert.equal((await read(player)).length,1);
  assert.equal((await read(gm)).length,1,'GM may read the actual Note but not enumerate the private dice library');
  assert.equal((await read(other)).length,0,'Private Note does not publish to other players');
  assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_member_custom_dice($1,$2)',[gm,campaign])).rows.length,0);
  assert.equal((await db.query('SELECT title FROM hollowgate_vtt.campaign_notes WHERE id=$1',[foreign])).rows[0].title,'Other Note',
   'Unauthorized face reference rolled back the whole Note save');
  await assert.rejects(()=>save(other,foreign,doc,'all'),/not authorized/);
  await save(player,root,doc,'all');
  assert.equal((await read(other)).length,1,'Shared Note grants only authorized current reads');
  await save(player,child,doc,'all');
  await save(player,root,empty,'private');
  assert.equal((await read(other)).length,0,'Parent privacy also gates a public child Note');
  await save(player,root,doc,'all');
  await save(player,child,empty);
  await db.query("UPDATE hollowgate_vtt.note_dice_face_links SET expires_at=now()-interval '1 second' WHERE note_id=$1",[child]);
  await db.query('SELECT hollowgate_vtt.collect_dice_faces($1)',[campaign]);
  assert.equal((await read(other)).length,1);
  await save(player,root,empty,'all');
  assert.equal((await read(other)).length,0,'Removed-face Undo grace is not a read grant to viewers');
  assert.equal((await read(player)).length,1,'Editor keeps its 24-hour Undo grace');
  await save(player,root,doc,'all');
  await db.query("UPDATE hollowgate_vtt.campaign_notes SET status='archived' WHERE id=$1",[root]);
  assert.equal((await read(player)).length,0,'Trash hides images but must keep the bytes');
  await db.query('SELECT hollowgate_vtt.collect_dice_faces($1)',[campaign]);
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.dice_face_blobs')).rows.length,1);
  await db.query("UPDATE hollowgate_vtt.campaign_notes SET status='active' WHERE id=$1",[root]);
  assert.equal((await read(other)).length,1,'Restore recovers identical shared bytes');
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",[gm,campaign,other]);
  assert.equal((await read(other)).length,0,'Revoked campaign membership immediately removes reads');
  assert.equal(Number((await db.query('SELECT hollowgate_vtt.dice_face_storage_used($1,$2) AS n',[campaign,player])).rows[0].n),
   5120+512,'Retained Note bytes and metadata still count toward the uploader quota');
  await save(player,root,empty);
  await db.query("UPDATE hollowgate_vtt.note_dice_face_links SET expires_at=now()-interval '1 second'");
  await db.query('SELECT hollowgate_vtt.collect_expired_dice_faces()');
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.dice_face_blobs')).rows.length,0,'GC removes bytes only after the last real reference and grace expire');
  const smoke=readFileSync(new URL('./custom-dice-clone.sql',import.meta.url),'utf8')
   .replace(/^\\set.*$/mg,'')
   .replace("current_database() NOT LIKE 'hg_dice_clone_%'","'hg_dice_clone_pglite' NOT LIKE 'hg_dice_clone_%'");
  await db.exec(smoke);
  // Exercise native HTTP services against the migrated engine, not fixture
  // JSON routes. Session identity is stubbed here; the container QA uses real
  // cloned auth sessions and the production session repository.
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,other]);
  const state={campaign,gm:{id:gm,token:'G'.repeat(43)},player:{id:player,token:'P'.repeat(43)},other:{id:other,token:'O'.repeat(43)}};
  // node-postgres returns bytea as Buffer; PGlite uses Uint8Array. Adapt the
  // driver boundary, never relax the production byte validation to fit tests.
  const pool={query:async(...args)=>{
   const result=await db.query(...args);
   return {...result,rows:result.rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>
    [key,['bytes','digest'].includes(key)&&value instanceof Uint8Array?Buffer.from(value):value])))};
  }};
  const core={customDice:createCustomDieService({pool}),library:createDiceLibraryService({pool})};
  const faceGate=await createDiceFaceImageGate({flag:'true',pool,core});
  const origin='https://staging.hollowgate.quest';
  const noop=async()=>{};
  const app=createApp({checkDatabase:noop,authHandler:createAuthHttpHandler({origin,login:noop,revokeSession:noop,
   getSessionUser:async token=>{
    const actor=[state.gm,state.player,state.other].find(a=>a.token===token);
    return actor?{id:actor.id,email:'qa@example.invalid',displayName:'QA',role:'standard'}:null;
   },
   campaigns:{list:noop,create:noop,update:noop},diceCore:core,diceFaceImages:faceGate,
   diceFormulas:createDiceFormulaService({pool,libraryEnabled:true}),
   campaignNotes:createCampaignNotesService({pool}),campaignChat:createCampaignChatService({pool}),
  })});
  app.listen(0,'127.0.0.1');await once(app,'listening');
  await db.exec('SET ROLE hollowgate_api_runtime');
  try{
   await smokeCustomDiceApi({baseURL:'http://127.0.0.1:'+app.address().port,state,origin,
    revoke:(actor,active)=>db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',$4)",[gm,campaign,actor,active])});
  }finally{
   app.closeAllConnections();await new Promise(resolve=>app.close(resolve));await db.exec('RESET ROLE');
  }
 }finally{await db.close();}
});
