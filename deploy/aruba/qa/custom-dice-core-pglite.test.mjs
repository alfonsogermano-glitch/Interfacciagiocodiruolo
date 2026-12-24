import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {validateCustomDieDefinition} from '../../../apps/aruba-api/src/custom-die-contract.mjs';
import {createCustomDieService} from '../../../apps/aruba-api/src/custom-die-service.mjs';
const id=n=>'b2000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),outsider=id(3),campaign=id(10),otherCampaign=id(11);
const sql=name=>readFileSync(new URL('../sql/'+name+'.sql',import.meta.url),'utf8');
const numeric=()=>({name:'QA numeric',sides:999,definitionMode:'numeric',faces:[]});
const symbolic=()=>({name:'QA symbolic',sides:6,faces:Array.from({length:6},(_,i)=>({
 index:i+1,role:'single',visual:{kind:'text',text:'Faccia '+(i+1)},numericValue:i+1}))});
test('Custom core SQL: owner privacy, revoked membership, validation, atomic patches, quota and runtime grants',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;');
  await db.exec(sql('001_auth_foundation'));
  await db.exec('CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id),name text,ruleset text);');
  for(const name of ['015_vtt_campaign_notes','016_vtt_campaign_members'])await db.exec(sql(name));
  for(const [actor,label] of [[gm,'gm'],[player,'player'],[outsider,'other']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",[actor,label+'@example.invalid',label]);
  for(const c of [campaign,otherCampaign])await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'QA','hsc')",[c,gm]);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  const before=JSON.stringify((await db.query('SELECT * FROM hollowgate_auth.users ORDER BY id')).rows);
  await db.exec(sql('dice/002_custom_dice_core'));
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_auth.users ORDER BY id')).rows),before);
  const service=createCustomDieService({pool:db});
  const read=async(actor,c=campaign)=>(await service.list(actor,c)).dice;
  const valid=async(data)=>(await db.query('SELECT hollowgate_vtt.valid_custom_die_core($1::jsonb) AS ok',[JSON.stringify(data)])).rows[0].ok;
  const canonical=validateCustomDieDefinition(symbolic());
  assert.equal(await valid(canonical),true);
  for(const field of Object.keys(canonical).filter(key=>key!=='iconName'))
   assert.equal(await valid({...canonical,[field]:null}),false,field+' cannot be null');
  const percentile=validateCustomDieDefinition({name:'d100',sides:100,resultDisplayMode:'grouped',quickRollQuantity:500,
   faces:['tens','units'].flatMap(role=>Array.from({length:10},(_,i)=>({index:i+1,role,
    visual:{kind:'icon',iconName:'Star'},numericValue:null})))});
  assert.equal(await valid(percentile),true);
  assert.equal(await valid({...percentile,quickRollQuantity:501}),false);
  assert.equal(await valid({...canonical,faces:canonical.faces.map(f=>({...f,index:1}))}),false);
  assert.equal(await valid({...canonical,faces:canonical.faces.map(f=>({...f,visual:{kind:'image',assetPath:'private',publicUrl:'https://example.org'}}))}),false);
  assert.equal(await valid({...canonical,campaignId:campaign}),false);
  assert.equal(await valid({...canonical,faces:canonical.faces.map(f=>({...f,role:null}))}),false);
  const playerDie=(await service.create(player,campaign,{id:id(20),...symbolic()})).die;
  assert.equal(playerDie.ownerProfileId,player);
  assert.equal((await read(player)).length,1);
  assert.equal((await read(gm)).length,0,'GM cannot enumerate another member private library');
  assert.equal((await read(outsider)).length,0);
  assert.equal((await read(player,otherCampaign)).length,0);
  await assert.rejects(()=>service.create(outsider,campaign,numeric()),e=>e.status===404);
  await assert.rejects(()=>service.update(gm,campaign,playerDie.id,{name:'spoof'}),e=>e.status===404);
  await assert.rejects(()=>service.remove(gm,campaign,playerDie.id),e=>e.status===404);
  await assert.rejects(()=>service.update(player,otherCampaign,playerDie.id,{name:'spoof'}),e=>e.status===404);
  const updated=(await service.update(player,campaign,playerDie.id,{name:'Aggiornato',iconName:'Star'})).die;
  assert.equal(updated.name,'Aggiornato');assert.equal(updated.faces.length,6);
  await assert.rejects(()=>service.update(player,campaign,playerDie.id,{sides:8}),e=>e.status===400);
  assert.equal((await read(player))[0].sides,6,'Rejected geometry edit is atomic');
  await assert.rejects(()=>service.create(player,campaign,{id:playerDie.id,...numeric()}),e=>e.status===409);
  const clone=(await service.create(player,campaign,{...symbolic(),name:'Duplicato'})).die;
  assert.notEqual(clone.id,playerDie.id);
  await service.remove(player,campaign,clone.id);
  assert.equal((await read(player)).length,1);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",[gm,campaign,player]);
  assert.equal((await read(player)).length,0);
  await assert.rejects(()=>service.update(player,campaign,playerDie.id,{name:'revoked'}),e=>e.status===404);
  await assert.rejects(()=>service.remove(player,campaign,playerDie.id),e=>e.status===404);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  assert.equal((await read(player))[0].name,'Aggiornato','Revocation preserves stored definitions');
  await db.query("UPDATE hollowgate_auth.users SET status='disabled' WHERE id=$1",[player]);
  assert.equal((await read(player)).length,0);
  await assert.rejects(()=>service.remove(player,campaign,playerDie.id),e=>e.status===404);
  await db.query("UPDATE hollowgate_auth.users SET status='active' WHERE id=$1",[player]);
  for(let i=0;i<200;i++)await service.create(gm,campaign,numeric());
  await assert.rejects(()=>service.create(gm,campaign,numeric()),e=>e.status===409);
  assert.equal((await read(gm)).length,200);
  await db.exec('SET ROLE hollowgate_api_runtime');
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.custom_dice'),/permission denied/);
  await assert.rejects(()=>db.query("DELETE FROM hollowgate_vtt.custom_dice"),/permission denied/);
  await assert.rejects(()=>db.query("SELECT hollowgate_vtt.valid_custom_die_core('{}')"),/permission denied/);
  assert.equal((await read(player)).length,1,'Runtime can use only the scoped SECURITY DEFINER routine');
  await service.remove(player,campaign,playerDie.id);
  assert.equal((await read(player)).length,0);
  await db.exec('RESET ROLE');
 }finally{await db.close();}
});
