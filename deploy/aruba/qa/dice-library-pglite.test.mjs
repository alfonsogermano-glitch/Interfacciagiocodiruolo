import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createCustomDieService} from '../../../apps/aruba-api/src/custom-die-service.mjs';
import {createDiceLibraryService} from '../../../apps/aruba-api/src/dice-library-service.mjs';
import {createDiceFormulaService} from '../../../apps/aruba-api/src/dice-formula-service.mjs';
import {applyDiceLibraryMove,getDiceLibraryNodes} from '../../../src/app/components/session/dice/diceFormulaLibrary.ts';
const id=n=>'b3000000-0000-4000-8000-'+String(n).padStart(12,'0');
const gm=id(1),player=id(2),outsider=id(3),campaign=id(10),otherCampaign=id(11);
const sql=name=>readFileSync(new URL('../sql/'+name+'.sql',import.meta.url),'utf8');
const numeric=name=>({name,sides:6,definitionMode:'numeric',faces:[]});
test('native dice folders: preservation, mixed ordering parity, depth/cycles, private scope and delete modes',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec('CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;');
  await db.exec(sql('001_auth_foundation'));
  await db.exec('CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid REFERENCES hollowgate_auth.users(id),name text,ruleset text);');
  for(const name of ['015_vtt_campaign_notes','016_vtt_campaign_members','dice/001_dice_formulas','dice/002_custom_dice_core'])await db.exec(sql(name));
  for(const [actor,label] of [[gm,'gm'],[player,'player'],[outsider,'outsider']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at) VALUES($1,$2,$3,'active',now())",[actor,label+'@example.invalid',label]);
  for(const c of [campaign,otherCampaign])await db.query("INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2,'QA','hsc')",[c,gm]);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,player]);
  const dice=createCustomDieService({pool:db}),folders=createDiceLibraryService({pool:db}),formulas=createDiceFormulaService({pool:db,libraryEnabled:true});
  const first=(await dice.create(gm,campaign,numeric('Primo'))).die;
  const playerDie=(await dice.create(player,campaign,numeric('Privato'))).die;
  const formula=(await formulas.create(gm,campaign,{name:'Formula esistente',items:[]})).formula;
  const preservedBefore=JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.dice_formulas ORDER BY id')).rows);
  const diceBefore=JSON.stringify((await db.query('SELECT id,campaign_id,owner_id,definition,sort_order,created_at,updated_at FROM hollowgate_vtt.custom_dice ORDER BY id')).rows);
  await db.exec(sql('dice/003_custom_dice_library_folders'));
  assert.equal(JSON.stringify((await db.query('SELECT * FROM hollowgate_vtt.dice_formulas ORDER BY id')).rows),preservedBefore,'Schema must not rewrite old formula data');
  assert.equal(JSON.stringify((await db.query('SELECT id,campaign_id,owner_id,definition,sort_order,created_at,updated_at FROM hollowgate_vtt.custom_dice ORDER BY id')).rows),diceBefore);
  assert.equal((await dice.list(gm,campaign)).dice[0].id,first.id);
  const folder=async(name,parentFolderId=null,actor=gm,c=campaign)=>(await folders.create(actor,c,{name,parentFolderId})).folder;
  const a=await folder('A'),b=await folder('B'),privateFolder=await folder('Segreta',null,player);
  await assert.rejects(()=>formulas.reorder(gm,campaign,[formula.id]),e=>e.status===404,'Old formula-only reorder must not corrupt a mixed library');
  const plain1=(await formulas.create(gm,otherCampaign,{name:'Plain1',items:[]})).formula;
  const plain2=(await formulas.create(gm,otherCampaign,{name:'Plain2',items:[]})).formula;
  await formulas.reorder(gm,otherCampaign,[plain2.id,plain1.id]);
  assert.deepEqual((await formulas.list(gm,otherCampaign)).formulas.map(f=>f.id),[plain2.id,plain1.id]);
  const savedInFolder=(await dice.create(gm,campaign,{...numeric('Creato in cartella'),folderId:a.id})).die;
  assert.equal(savedInFolder.folderId,a.id);
  const formulaInFolder=(await formulas.create(gm,campaign,{name:'Creata in cartella',items:[],folderId:a.id})).formula;
  assert.equal(formulaInFolder.folderId,a.id);
  const countDiceBefore=(await dice.list(gm,campaign)).dice.length;
  const countFormulasBefore=(await formulas.list(gm,campaign)).formulas.length;
  await assert.rejects(()=>dice.create(gm,campaign,{...numeric('Destinazione proibita'),folderId:privateFolder.id}),e=>e.status===404);
  await assert.rejects(()=>formulas.create(gm,campaign,{name:'Destinazione proibita',items:[],folderId:privateFolder.id}),e=>e.status===404);
  assert.equal((await dice.list(gm,campaign)).dice.length,countDiceBefore,'Failed create/move must roll back the new die');
  assert.equal((await formulas.list(gm,campaign)).formulas.length,countFormulasBefore,'Failed create/move must roll back the new formula');
  const load=async()=>({
   formulas:(await formulas.list(gm,campaign)).formulas,
   customDice:(await dice.list(gm,campaign)).dice,
   folders:(await folders.list(gm,campaign)).folders,
  });
  const order=(state,parent)=>getDiceLibraryNodes(state.formulas,state.customDice,state.folders,parent).map(n=>[n.kind,n.id,n.sortOrder]);
  async function move(kind,nodeId,parent,index){
   const before=await load();
   const expected=applyDiceLibraryMove(before.formulas,before.customDice,before.folders,kind,nodeId,parent,index);
   await folders.move(gm,campaign,{nodeType:kind,nodeId,destinationFolderId:parent,destinationIndex:index});
   const actual=await load();
   for(const parentId of [null,...actual.folders.map(f=>f.id)])assert.deepEqual(order(actual,parentId),order(expected,parentId),'SQL movement must match original mixed library ordering');
  }
  await move('formula',formula.id,a.id,0);
  await move('custom-die',first.id,a.id,0);
  await move('folder',b.id,a.id,1);
  await move('formula',formula.id,null,0);
  await move('formula',formula.id,a.id,1000);
  await move('custom-die',first.id,a.id,1000);
  assert.equal((await dice.update(gm,campaign,first.id,{name:'Rinominato'})).die.folderId,a.id,'Metadata updates preserve folder');
  assert.equal((await folders.list(gm,campaign)).folders.some(f=>f.id===privateFolder.id),false);
  assert.equal((await folders.list(outsider,campaign)).folders.length,0);
  const forbidden=[
   ()=>folders.move(gm,campaign,{nodeType:'custom-die',nodeId:playerDie.id,destinationFolderId:a.id,destinationIndex:0}),
   ()=>folders.move(gm,campaign,{nodeType:'folder',nodeId:a.id,destinationFolderId:privateFolder.id,destinationIndex:0}),
   ()=>folders.update(gm,campaign,privateFolder.id,{name:'spoof'}),
   ()=>folders.remove(gm,campaign,privateFolder.id,{deleteContents:true}),
   ()=>folders.create(gm,otherCampaign,{name:'wrong campaign',parentFolderId:a.id}),
  ];
  for(const operation of forbidden)await assert.rejects(operation,e=>e.status===404);
  await assert.rejects(()=>folders.move(gm,campaign,{nodeType:'folder',nodeId:a.id,destinationFolderId:b.id,destinationIndex:0}),e=>e.status===400);
  const l3=await folder('Livello3',b.id),l4=await folder('Livello4',l3.id),l5=await folder('Livello5',l4.id);
  await assert.rejects(()=>folder('Livello6',l5.id),e=>e.status===400);
  await assert.rejects(()=>folders.move(gm,campaign,{nodeType:'folder',nodeId:a.id,destinationFolderId:l5.id,destinationIndex:0}),e=>e.status===400);
  const x=await folder('X'),y=await folder('Y',x.id);
  await assert.rejects(()=>folders.move(gm,campaign,{nodeType:'folder',nodeId:b.id,destinationFolderId:y.id,destinationIndex:0}),e=>e.status===400,'Whole subtree, not just destination, must fit five levels');
  await folders.remove(gm,campaign,a.id,{deleteContents:false});
  assert.equal((await dice.list(gm,campaign)).dice.find(d=>d.id===first.id).folderId,null);
  assert.equal((await formulas.list(gm,campaign)).formulas.find(f=>f.id===formula.id).folderId,null);
  assert.equal((await folders.list(gm,campaign)).folders.find(f=>f.id===b.id).parentFolderId,null,'Default delete promotes immediate contents only');
  await folders.move(gm,campaign,{nodeType:'custom-die',nodeId:first.id,destinationFolderId:l5.id,destinationIndex:0});
  await folders.move(gm,campaign,{nodeType:'formula',nodeId:formula.id,destinationFolderId:b.id,destinationIndex:0});
  await folders.remove(gm,campaign,b.id,{deleteContents:true});
  assert.equal((await dice.list(gm,campaign)).dice.some(d=>d.id===first.id),false);
  assert.equal((await formulas.list(gm,campaign)).formulas.some(f=>f.id===formula.id),false);
  assert.equal((await folders.list(gm,campaign)).folders.some(f=>[b.id,l3.id,l4.id,l5.id].includes(f.id)),false);
  assert.equal((await dice.list(player,campaign)).dice[0].id,playerDie.id,'Recursive delete never crosses owner');
  assert.equal((await folders.list(gm,campaign)).folders.some(f=>f.id===x.id),true);
  const renamed=(await folders.update(player,campaign,privateFolder.id,{name:'Nuovo',iconName:'Star'})).folder;
  assert.equal(renamed.name,'Nuovo');
  assert.equal((await folders.update(player,campaign,privateFolder.id,{iconName:null})).folder.iconName,null);
  const playerFormula=(await formulas.create(player,campaign,{name:'Privata giocatore',items:[],folderId:privateFolder.id})).formula;
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",[gm,campaign,player]);
  assert.equal((await folders.list(player,campaign)).folders.length,0);
  for(const operation of [
   ()=>folder('revoked',null,player),
   ()=>folders.update(player,campaign,privateFolder.id,{name:'revoked'}),
   ()=>folders.remove(player,campaign,privateFolder.id,{deleteContents:true}),
   ()=>folders.move(player,campaign,{nodeType:'custom-die',nodeId:playerDie.id,destinationFolderId:null,destinationIndex:0}),
   ()=>formulas.update(player,playerFormula.id,{name:'revoked'}),
   ()=>formulas.remove(player,playerFormula.id),
  ])await assert.rejects(operation,e=>e.status===404);
  const count=(await folders.list(gm,campaign)).folders.length;
  for(let n=count;n<200;n++)await folder('Quota '+n);
  await assert.rejects(()=>folder('Oltre quota'),e=>e.status===409);
  assert.equal((await folders.list(gm,campaign)).folders.length,200,'Rejected create leaves no partial folder');
  await db.exec('SET ROLE hollowgate_api_runtime');
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.dice_library_folders'),/permission denied/);
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.dice_library_nodes($1,$2)',[gm,campaign]),/permission denied/);
  await assert.rejects(()=>db.query("SELECT hollowgate_vtt.save_member_custom_die_core($1,$2,$3,'{}',true)",[gm,campaign,id(99)]),/permission denied/);
  assert.equal((await folders.list(gm,campaign)).folders.length,200);
 }finally{await db.close();}
});
