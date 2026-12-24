import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {validateCustomDieDefinition} from '../../../apps/aruba-api/src/custom-die-contract.mjs';
import {createCampaignChatService} from '../../../apps/aruba-api/src/campaign-chat-service.mjs';
const id=n=>'b8000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),outsider=id(3),campaign=id(10);
const sql=name=>readFileSync(new URL('../sql/'+name+'.sql',import.meta.url),'utf8');
test('published roll snapshots retain private face bytes without exposing private libraries',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;');
  await db.exec(sql('001_auth_foundation'));
  await db.exec('CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id),name text,ruleset text);');
  for(const name of ['015_vtt_campaign_notes','016_vtt_campaign_members','chat/001_campaign_chat',
   'dice/001_dice_formulas','dice/002_custom_dice_core','dice/003_custom_dice_library_folders',
   'dice/004_custom_dice_face_storage'])await db.exec(sql(name));
  for(const [actor,label] of [[gm,'gm'],[player,'player'],[outsider,'other']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",[actor,label+'@example.invalid',label]);
  await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'QA','hsc')",[campaign,gm]);
  for(const actor of [player,outsider])await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,actor]);
  const die=id(50),roll=id(52),ref=id(53);
  const bytes=Buffer.alloc(20,7);
  const uploaded=(await db.query("SELECT * FROM hollowgate_vtt.upload_member_dice_face($1,$2,$3,'image/webp',1,1,$4)",[player,campaign,die,bytes])).rows[0];
  const image=uploaded.image_id;
  const definition=validateCustomDieDefinition({name:'Facce',sides:6,faces:Array.from({length:6},(_,i)=>({index:i+1,role:'single',numericValue:i+1,
   visual:i===0?{kind:'image',assetPath:image,publicUrl:`/vtt/campaigns/${campaign}/dice-face-images/${image}/content`}:{kind:'icon',iconName:'Star'}}))},{faceImagesEnabled:true,campaignId:campaign});
  assert.equal((await db.query('SELECT hollowgate_vtt.can_read_private_dice_face($1,$2,$3) AS ok',[player,campaign,image])).rows[0].ok,true);
  await db.query("SELECT hollowgate_vtt.save_member_custom_die($1,$2,$3,$4::jsonb,true)",[player,campaign,die,JSON.stringify(definition)]);
  await db.exec(sql('dice/005_published_dice_faces'));
  const chat=createCampaignChatService({pool:db});
  const payload={visibility:'public',sourceItems:[{kind:'custom-die',customDie:definition}]};
  const send=(actor,messageId,rollPayload=payload)=>chat.send(actor,campaign,{id:messageId,kind:'roll',content:'Tiro',roll:rollPayload});
  const count=async table=>Number((await db.query(`SELECT count(*) AS n FROM hollowgate_vtt.${table}`)).rows[0].n);
  const read=async actor=>(await db.query('SELECT * FROM hollowgate_vtt.read_member_dice_face($1,$2,$3)',[actor,campaign,image])).rows;
  await db.exec('SET ROLE hollowgate_api_runtime');
  await assert.rejects(()=>send(gm,roll),/not authorized/);
  await assert.rejects(()=>chat.send(gm,campaign,{id:ref,content:'Citazione privata vietata',
   quote:{kind:'roll',diceFaces:[{face:definition.faces[0],count:1}]}}),/not authorized/);
  await assert.rejects(()=>send(player,roll,{...payload,visibility:'secret'}),/not authorized/);
  await db.exec('RESET ROLE');
  assert.equal(await count('campaign_chat_messages'),0,'Publication failure rolls back the message');
  assert.equal(await count('dice_face_publications'),0,'No orphan publication after failed insert');
  assert.equal((await read(gm)).length,0,'Failed and secret rolls never grant read access');
  const foreign=structuredClone(payload);
  foreign.sourceItems[0].customDie.faces[0].visual.publicUrl=`/vtt/campaigns/${id(900)}/dice-face-images/${image}/content`;
  await assert.rejects(()=>send(player,id(80),foreign),/Invalid dice face reference/);
  assert.equal(await count('campaign_chat_messages'),0,'Foreign image references roll back inserts');
  const usageBefore=Number((await db.query('SELECT hollowgate_vtt.dice_face_storage_used($1,$2) AS n',[campaign,player])).rows[0].n);
  await db.exec('SET ROLE hollowgate_api_runtime');
  assert.equal((await send(player,roll)).message.id,roll,'Exercise the actual JS chat service under runtime privileges');
  await db.exec('RESET ROLE');
  assert.equal(await count('dice_face_publications'),1,'Repeated faces share one publication row');
  await assert.rejects(()=>db.query(`INSERT INTO hollowgate_vtt.dice_face_publications(campaign_id,context,ref_id,owner_id,image_id)
   VALUES($1,'note-widget',$2,$3,$4)`,[campaign,roll,player,image]),/check constraint/);
  await assert.rejects(()=>db.query(`INSERT INTO hollowgate_vtt.dice_face_publications(campaign_id,context,ref_id,owner_id,image_id)
   VALUES($1,'chat-roll',$2,$3,$4)`,[campaign,id(999),player,image]),/foreign key constraint/);
  assert.equal(Number((await db.query('SELECT hollowgate_vtt.dice_face_storage_used($1,$2) AS n',[campaign,player])).rows[0].n),usageBefore+512,
   'Publication metadata is charged even when bytes are already deduplicated');
  await send(player,roll);
  assert.equal(await count('dice_face_publications'),1,'Idempotent message replay cannot create more publications');
  // The real row, not a caller-supplied payload, determines all publications.
  await chat.send(player,campaign,{id:ref,content:'Messaggio esistente'});
  await send(player,ref);
  assert.equal(await count('dice_face_publications'),1,'A conflicting existing non-roll ID cannot publish images');
  const quoteId=id(81);
  await chat.send(gm,campaign,{id:quoteId,content:'Citazione',quote:{kind:'roll',diceFaces:[{face:definition.faces[0],count:1}]}});
  assert.equal(await count('dice_face_publications'),2,'A public quote independently retains the image');
  // Fill GM metadata to the exact real 2 MiB limit in a rolled-back fixture
  // transaction. No quota function is stubbed or weakened.
  await db.exec('BEGIN');
  await db.query(`INSERT INTO hollowgate_vtt.campaign_chat_messages(id,campaign_id,sender_id,kind,content)
   SELECT ('b8100000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,$1,$2,'message','quota fixture'
   FROM generate_series(1,4095) n`,[campaign,gm]);
  await db.query(`INSERT INTO hollowgate_vtt.dice_face_publications(campaign_id,context,ref_id,owner_id,image_id)
   SELECT $1,'chat-roll',('b8100000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,$2,$3
   FROM generate_series(1,4095) n`,[campaign,gm,image]);
  await db.query('SELECT hollowgate_vtt.assert_dice_library_metadata_quota($1,$2)',[gm,campaign]);
  await db.exec('SAVEPOINT quota_attempt;SET LOCAL ROLE hollowgate_api_runtime');
  await assert.rejects(()=>chat.send(gm,campaign,{id:id(82),content:'Over quota',quote:{
   kind:'roll',diceFaces:[{face:definition.faces[0],count:1}],
  }}),/Custom dice metadata quota reached/);
  await db.exec('ROLLBACK TO SAVEPOINT quota_attempt');
  assert.equal((await db.query('SELECT id FROM hollowgate_vtt.campaign_chat_messages WHERE id=$1',[id(82)])).rows.length,0);
  assert.equal((await db.query('SELECT ref_id FROM hollowgate_vtt.dice_face_publications WHERE ref_id=$1',[id(82)])).rows.length,0);
  await db.exec('ROLLBACK');
  assert.equal(await count('dice_face_publications'),2,'Quota failure leaves no publication');
  assert.equal(await count('campaign_chat_messages'),3,'Quota failure leaves no message');
  await db.exec('SET ROLE hollowgate_api_runtime');
  await assert.rejects(()=>db.query('SELECT hollowgate_vtt.publish_inserted_chat_dice_faces()'),/permission denied/);
  await assert.rejects(()=>db.query('INSERT INTO hollowgate_vtt.dice_face_publications(campaign_id,context,ref_id,owner_id,image_id) VALUES($1,$2,$3,$4,$5)',
   [campaign,'note-widget',id(99),player,image]),/permission denied/);
  await db.exec('RESET ROLE');
  assert.equal((await read(gm)).length,1);
  assert.equal((await read(outsider)).length,1,'Published roll face is readable by campaign members, not the private library');
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM hollowgate_vtt.dice_face_links')).rows[0].n),1);
  const tables=async()=>Number((await db.query('SELECT count(*) AS n FROM hollowgate_vtt.dice_face_blobs')).rows[0].n);
  await db.query("SELECT hollowgate_vtt.save_member_custom_die($1,$2,$3,$4::jsonb,false)",[player,campaign,die,JSON.stringify({faces:definition.faces.map(f=>({...f,visual:{kind:'icon',iconName:'Star'}}))})]);
  await db.query("UPDATE hollowgate_vtt.dice_face_links SET expires_at=now()-interval '1 second'");
  await db.query('SELECT hollowgate_vtt.collect_dice_faces($1)',[campaign]);
  assert.equal(await tables(),1,'Published snapshot keeps canonical bytes after the die stops using them');
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",[gm,campaign,player]);
  assert.equal((await read(player)).length,0,'Revoked actor cannot read published faces');
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  await chat.remove(player,campaign,roll);
  await db.exec('RESET ROLE');
  assert.equal(await count('dice_face_publications'),1,'Deleting the roll preserves the quote publication');
  await db.query('SELECT hollowgate_vtt.collect_dice_faces($1)',[campaign]);
  assert.equal(await tables(),1,'Quote still retains snapshot bytes after the source roll is deleted');
  await chat.remove(gm,campaign,quoteId);
  assert.equal(await count('dice_face_publications'),0,'Deleting the last real reference cascades publication cleanup');
  await db.query('SELECT hollowgate_vtt.collect_dice_faces($1)',[campaign]);
  assert.equal(await tables(),0,'Unreferenced bytes are collected once publication is explicitly removed');
  await db.exec('SET ROLE hollowgate_api_runtime');
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.dice_face_publications'),/permission denied/);
  await assert.rejects(()=>db.query('SELECT hollowgate_vtt.publish_dice_faces($1,$2,$3,$4,$5,$6)',[player,campaign,'chat-roll',ref,JSON.stringify(definition),true]),/does not exist/);
  await db.exec('RESET ROLE');
 }finally{await db.close();}
});
