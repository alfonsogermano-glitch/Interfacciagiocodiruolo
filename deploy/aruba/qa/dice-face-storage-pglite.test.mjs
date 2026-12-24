import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createCustomDieService} from '../../../apps/aruba-api/src/custom-die-service.mjs';
import {createDiceFaceImageService} from '../../../apps/aruba-api/src/dice-face-image-service.mjs';
import {diceFaceImageSource} from '../../../apps/aruba-api/src/dice-face-reference.mjs';
const id=n=>'b6000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),other=id(3),outsider=id(4),campaign=id(10),secondCampaign=id(11);
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=','base64');
const symbolic=visual=>({name:'Facce',sides:6,faces:Array.from({length:6},(_,i)=>({
 index:i+1,role:'single',numericValue:i+1,visual:visual??{kind:'icon',iconName:'Star'}}))});
const sql=name=>readFileSync(new URL('../sql/'+name+'.sql',import.meta.url),'utf8');
test('private dice images: lease isolation, authorized commit, dedup, atomic refusal, Undo, GC, quotas and least privilege',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;');
  await db.exec(sql('001_auth_foundation'));
  await db.exec('CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id),name text,ruleset text);');
  for(const name of ['015_vtt_campaign_notes','016_vtt_campaign_members','dice/001_dice_formulas',
   'dice/002_custom_dice_core','dice/003_custom_dice_library_folders'])await db.exec(sql(name));
  for(const [actor,label] of [[gm,'gm'],[player,'player'],[other,'other'],[outsider,'outsider']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",[actor,label+'@example.invalid',label]);
  for(const c of [campaign,secondCampaign])await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'QA','hsc')",[c,gm]);
  for(const actor of [player,other])await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,actor]);
  const basic=createCustomDieService({pool:db});
  const old=(await basic.create(player,campaign,{id:id(50),...symbolic()})).die;
  await basic.update(player,campaign,old.id,{name:'Piano SQL già usato'});
  const before=JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.custom_dice ORDER BY id')).rows);
  await db.exec(sql('dice/004_custom_dice_face_storage'));
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.custom_dice ORDER BY id')).rows),before);
  const imageService=createDiceFaceImageService({pool:{query:async(...args)=>{
   const result=await db.query(...args);
   return {...result,rows:result.rows.map(row=>({...row,...(row.bytes?{bytes:Buffer.from(row.bytes),digest:Buffer.from(row.digest)}:{})}))};
  }}});
  const dice=createCustomDieService({pool:db,faceImagesEnabled:true});
  const count=async table=>Number((await db.query('SELECT count(*) AS n FROM hollowgate_vtt.'+table)).rows[0].n);
  const upload=(actor,die,c=campaign)=>imageService.upload(actor,c,die,{mimeType:'image/png',dataBase64:png.toString('base64')});
  const draft=id(30),copy=id(31);
  const first=await upload(player,draft),second=await upload(player,draft);
  assert.equal(first.imageId,second.imageId);assert.notEqual(first.leaseId,second.leaseId);
  assert.equal(await count('dice_face_blobs'),1);
  await assert.rejects(()=>imageService.read(gm,campaign,first.imageId),e=>e.status===404,'Campaign owner cannot read a private pending face');
  await assert.rejects(()=>upload(outsider,id(60)),e=>e.status===404);
  await assert.rejects(()=>upload(other,old.id),e=>e.status===404,'A member cannot upload to another owner die');
  await assert.rejects(()=>upload(player,draft,secondCampaign),e=>e.status===404);
  await imageService.cancel(player,campaign,draft,first.imageId,{leaseId:first.leaseId});
  await imageService.cancel(player,campaign,draft,first.imageId,{leaseId:first.leaseId});
  assert.deepEqual((await imageService.read(player,campaign,first.imageId)).bytes,png,'Cancelling one lease cannot remove the other window image');
  const visual={kind:'image',assetPath:first.imageId,publicUrl:first.publicUrl};
  const committed=(await dice.create(player,campaign,{id:draft,...symbolic(visual)})).die;
  assert.equal(committed.faces[0].visual.publicUrl,first.publicUrl);
  assert.equal(await count('dice_face_links'),1,'Six identical faces require one reference, not six blobs');
  await imageService.cancel(player,campaign,draft,first.imageId,{leaseId:second.leaseId});
  assert.deepEqual((await imageService.read(player,campaign,first.imageId)).bytes,png,'Late cancellation cannot delete a committed image');
  // Pre-004 prepared save plans must also go through the new reference hook.
  await dice.update(player,campaign,old.id,{faces:symbolic(visual).faces});
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM hollowgate_vtt.dice_face_links WHERE die_id=$1',[old.id])).rows[0].n),1);
  await dice.create(player,campaign,{id:copy,...symbolic(visual)});
  assert.equal(await count('dice_face_blobs'),1,'Copying a die never copies canonical bytes');
  const diceBeforeRejected=await count('custom_dice');
  await assert.rejects(()=>dice.create(other,campaign,symbolic(visual)),e=>e.status===404);
  assert.equal(await count('custom_dice'),diceBeforeRejected,'A forged face ID cannot leave a partially saved die');
  const wrong={...visual,publicUrl:diceFaceImageSource(secondCampaign,first.imageId)};
  await assert.rejects(()=>dice.update(player,campaign,draft,{faces:symbolic(wrong).faces}),e=>e.status===400);
  const patch=JSON.stringify({faces:symbolic(wrong).faces.map(f=>({...f,label:null,resultGroup:null,isLibraryIcon:false}))});
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.save_member_custom_die($1,$2,$3,$4::jsonb,false)',[player,campaign,draft,patch]),/not authorized/);
  assert.equal((await dice.list(player,campaign)).dice.find(d=>d.id===draft).faces[0].visual.publicUrl,visual.publicUrl);
  const gmUpload=await upload(gm,id(70));
  assert.equal(gmUpload.imageId,first.imageId,'Dedup is within campaign, not a copy per participant');
  await imageService.cancel(gm,campaign,id(70),gmUpload.imageId,{leaseId:gmUpload.leaseId});
  await assert.rejects(()=>imageService.read(gm,campaign,first.imageId),e=>e.status===404,'Identical bytes do not expose the other owner library after its own lease ends');
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",[gm,campaign,player]);
  await assert.rejects(()=>imageService.read(player,campaign,first.imageId),e=>e.status===404);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  for(const die of [old.id,draft,copy])await dice.update(player,campaign,die,{faces:symbolic().faces});
  assert.equal((await imageService.read(player,campaign,first.imageId)).bytes.length,png.length,'Removed faces retain Undo grace');
  await dice.update(player,campaign,draft,{faces:symbolic(visual).faces});
  await db.query("UPDATE hollowgate_vtt.dice_face_links SET expires_at=now()-interval '1 second'");
  await db.query('SELECT hollowgate_vtt.collect_dice_faces($1)',[campaign]);
  assert.equal(await count('dice_face_blobs'),1,'GC repairs a live reference rather than losing an image');
  await dice.update(player,campaign,draft,{faces:symbolic().faces});
  await db.query("UPDATE hollowgate_vtt.dice_face_links SET expires_at=now()-interval '1 second'");
  await db.query('SELECT hollowgate_vtt.collect_dice_faces($1)',[campaign]);
  assert.equal(await count('dice_face_blobs'),0);
  const stale=await upload(player,id(80));
  await db.query("UPDATE hollowgate_vtt.dice_face_leases SET expires_at=now()-interval '1 second'");
  await imageService.collectExpired();
  await assert.rejects(()=>imageService.read(player,campaign,stale.imageId),e=>e.status===404);
  // Exercise byte quotas through SQL with bounded synthetic already-optimized
  // byte arrays. Raster/mime authenticity is checked independently at API.
  let quotaHit=false,successful=0;
  for(let n=0;n<80;n++){
   const beforeCount=await count('dice_face_blobs');
   try{
    await db.query("SELECT * FROM hollowgate_vtt.upload_member_dice_face($1,$2,$3,'image/webp',512,512,$4)",
     [gm,campaign,id(100+Math.floor(n/20)),Buffer.alloc(131072,n)]);
    successful++;
   }catch(error){
    assert.match(error.message,/quota reached/);quotaHit=true;
    assert.equal(await count('dice_face_blobs'),beforeCount,'Quota refusal rolls back bytes and lease');break;
   }
  }
  assert.equal(quotaHit,true);assert.ok(successful>20&&successful<80);
  for(let n=0;n<200;n++)await upload(gm,id(90),secondCampaign);
  await assert.rejects(()=>upload(gm,id(90),secondCampaign),e=>e.status===409);
  await db.exec('SET ROLE hollowgate_api_runtime');
  for(const table of ['dice_face_blobs','dice_face_links','dice_face_leases'])
   await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.'+table),/permission denied/);
  await assert.rejects(()=>db.query('SELECT hollowgate_vtt.collect_dice_faces($1)',[campaign]),/permission denied/);
  await assert.rejects(()=>db.query("SELECT * FROM hollowgate_vtt.save_member_custom_die_core_before_faces($1,$2,$3,'{}',true)",[gm,campaign,id(99)]),/permission denied/);
  assert.equal((await imageService.collectExpired()).collected<=10,true);
 }finally{await db.close();}
});
