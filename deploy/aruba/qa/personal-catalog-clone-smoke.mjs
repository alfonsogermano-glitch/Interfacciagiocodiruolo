// Executed inside the current API container against a DISPOSABLE DB only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {configureLogicalCharacterCatalog,requireLogicalCharacterSafety} from '/app/src/logical-character-catalog-startup.mjs';
import {createLogicalCharacterService} from '/app/src/logical-character-service.mjs';
import {configureNativeCatalog} from '/app/src/native-catalog-startup.mjs';

const database=process.argv[2];
assert.match(database??'',/^hg_personal_qa_\d+$/);
assert.notEqual(database,process.env.PGDATABASE);
const password=(await readFile(process.env.POSTGRES_PASSWORD_FILE,'utf8')).trim();
const pool=new Pool({host:process.env.PGHOST,port:Number(process.env.PGPORT??5432),
 user:process.env.PGUSER,password,database,max:1,connectionTimeoutMillis:5000});
try{
 assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,database);
 await requireLogicalCharacterSafety({pool});
 const logical=await configureLogicalCharacterCatalog({flag:'true',
  logicalCharacters:createLogicalCharacterService({pool}),pool});
 const native=await configureNativeCatalog({flag:'true',authEnabled:true,campaigns:{},pool});
 assert(logical&&native.nativeCatalog&&native.nativeCatalogNotes);
 const player='78e9543f-bb7c-440b-a8fb-bccb4f966295';
 const gm='3c298159-e7d1-4507-ad06-b44765968162';
 const sheetData={style:'Jock',viaggio:'Campione',ambiti:{Fisico:2,Scuola:1,Carisma:1,Strada:1},
  abilita:{},tratti:[],equipment:[],freschezza:12,maxFreschezza:12,
  follia:0,maxFollia:9,conditions:[],turbe:[],audacia:3,prodigi:0};
 const body={name:'QA CLONE ONLY personal character',ruleset:'hsc',sheetData};
 const created=(await logical.create(player,body)).character;
 assert.equal(created.logicalOwnerId,player);
 assert.equal(created.ownerId,player);
 assert.equal(created.campaignId,null);
 assert.equal((await logical.read(player,created.id)).character.id,created.id);
 await assert.rejects(()=>logical.read(gm,created.id),{status:404});
 const saved=(await logical.save(player,created.id,{...body,name:'QA updated',revision:created.revision})).character;
 assert.equal(saved.revision,created.revision+1);
 assert.equal(saved.campaignId,null);
 assert((await logical.list(player)).characters.some(row=>row.id===created.id));
 const png=await native.nativeCatalog.create(player,'npcs',{name:'QA CLONE ONLY NPC',ruleset:'hsc',data:{description:'QA'}});
 assert(png.item);
 assert.equal(png.item.ownerId,player);
 assert.equal(png.item.campaignId,null);
 if(process.argv[3]==='visibility'){
  const {createNarrativeContentService}=await import('/app/src/narrative-content-service.mjs');
  const narrative=createNarrativeContentService({pool});
  const campaign='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
  const imported=(await narrative.list(gm,campaign,'npcs')).items.filter(row=>row.name==='Isaac Burns');
  assert.equal(imported.length,1,'Expected unique imported NPC on clone');
  const current=imported[0],npc=current.id;
  const stripVisibility=row=>Object.fromEntries(Object.entries(row)
   .filter(([key])=>!['visibleToPlayers','visible_to_players'].includes(key)));
  const before=stripVisibility(current);
  await assert.rejects(()=>narrative.setVisibility(player,campaign,'npcs',npc,{visibleToPlayers:true}),{status:404});
  for(const visibleToPlayers of [false,true]){
   await narrative.setVisibility(gm,campaign,'npcs',npc,{visibleToPlayers});
   const after=(await narrative.list(gm,campaign,'npcs')).items.find(row=>row.id===npc);
   assert.equal(after.visibleToPlayers,visibleToPlayers);
   assert.deepEqual(stripVisibility(after),before,'Visibility must not rewrite Note/media payload');
   const visible=(await pool.query(
    "SELECT id FROM hollowgate_vtt.list_member_visible_narrative_sheets($1,$2,'npcs')",
    [player,campaign])).rows.some(row=>row.id===npc);
   assert.equal(visible,visibleToPlayers);
  }
  console.log('CANDIDATE_VISIBILITY_CLONE_OK: imported NPC show/hide, privacy and unchanged Note/media fields');
 }
 console.log('PERSONAL_CATALOG_CLONE_OK: original runtime gates and player-owned unassigned create/read/save/list isolation');
}finally{await pool.end();}
