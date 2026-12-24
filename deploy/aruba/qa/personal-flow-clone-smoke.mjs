// Candidate modules + restricted runtime user. Writes to guarded clone ONLY.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {createLogicalCharacterService} from '/app/src/logical-character-service.mjs';
import {configureLogicalCharacterCatalog} from '/app/src/logical-character-catalog-startup.mjs';
import {configurePersonalCampaignAttachments} from '/app/src/personal-campaign-attachment-service.mjs';
import {createCharacterService} from '/app/src/character-service.mjs';
import {createPlayerCharacterService} from '/app/src/player-character-service.mjs';
import {createCharacterAssignmentService} from '/app/src/character-assignment-service.mjs';
import {createCharacterPortraitService} from '/app/src/character-portrait-service.mjs';
const database=process.argv[2];
assert.match(database??'',/^hg_flow_qa_\d+$/);assert.notEqual(database,process.env.PGDATABASE);
const password=(await readFile(process.env.POSTGRES_PASSWORD_FILE,'utf8')).trim();
const pool=new Pool({host:process.env.PGHOST,port:Number(process.env.PGPORT??5432),user:process.env.PGUSER,
 password,database,max:2,connectionTimeoutMillis:5000});
try{
 assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,database);
 const player='78e9543f-bb7c-440b-a8fb-bccb4f966295',gm='3c298159-e7d1-4507-ad06-b44765968162';
 const campaign='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
 const logical=createLogicalCharacterService({pool});
 const catalog=await configureLogicalCharacterCatalog({flag:'true',logicalCharacters:logical,pool});
 assert(catalog.media?.wizardEnabled,'SQL 050 media gate must be ready');
 const services={characters:createCharacterService({pool}),playerCharacters:createPlayerCharacterService({pool}),
  characterAssignments:createCharacterAssignmentService({pool}),characterPortraits:createCharacterPortraitService({pool})};
 const personal=await configurePersonalCampaignAttachments({pool,...services});
 assert(personal,'SQL 051 services must be ready');
 const sheetData={style:'Jock',viaggio:'Campione',ambiti:{Fisico:2,Scuola:1,Carisma:1,Strada:1},
  abilita:{Muscoli:1},tratti:[],equipment:[],notes:'PRIVATE CLONE STORY',privateQA:'DO NOT SHARE',
  freschezza:12,maxFreschezza:12,follia:0,maxFollia:9,conditions:[],turbe:[],audacia:3,prodigi:0};
 const image={revision:0,mimeType:'image/png',dataBase64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII='};
 const body={name:'QA CLONE ONLY wizard+campaign',ruleset:'hsc',sheetData,requestId:crypto.randomUUID(),
  media:{portrait:image,source:image,cover:image}};
 const created=(await catalog.media.saveWizard(player,null,body)).character,id=created.id;
 assert.equal(created.campaignId,null);
 assert.deepEqual(created.personalMedia,{portrait:1,source:1,cover:1});
 assert.equal((await catalog.media.saveWizard(player,null,body)).character.id,id,'Retry must retain canonical ID');
 await assert.rejects(()=>catalog.media.saveWizard(player,null,{...body,requestId:crypto.randomUUID(),
  media:{portrait:{...image,revision:9}}}),{status:409});
 assert.equal((await logical.assign(player,id,campaign)).assignment.outcome,'assigned');
 let own=(await catalog.read(player,id)).character;
 assert.equal(own.ownerId,player);assert.equal(own.logicalOwnerId,player);assert.equal(own.campaignId,campaign);
 assert.equal(own.personalAttachment,true);assert.equal(own.revision,created.revision);
 assert.deepEqual(own.sheetData,created.sheetData);assert.deepEqual(own.personalMedia,created.personalMedia);
 const gmRow=(await services.characters.list(gm,campaign)).characters.find(row=>row.id===id);
 assert(gmRow);assert.equal(gmRow.personalOwnerId,player);assert.equal(gmRow.canEditPersonal,false);
 assert.equal(gmRow.sheetData.notes,undefined);assert.equal(gmRow.sheetData.privateQA,undefined);
 assert((await services.characterAssignments.list(gm,campaign)).assignments.some(row=>row.characterId===id&&row.playerId===player));
 assert((await services.playerCharacters.listMemberSheets(player,campaign)).characters.some(row=>row.id===id&&row.canEditPersonal));
 await assert.rejects(()=>personal.read(gm,campaign,id),{status:404});
 const publicRow=(await personal.read(player,campaign,id)).character;
 const save={revision:1,name:'QA updated through campaign',sheetData:{...publicRow.sheetData,freschezza:9,notes:'FORGED'}};
 assert.equal((await personal.save(player,campaign,id,save)).character.personalRevision,2);
 await assert.rejects(()=>personal.save(player,campaign,id,save),{status:409});
 await assert.rejects(()=>personal.save(gm,campaign,id,{...save,revision:2}),{status:404});
 own=(await catalog.read(player,id)).character;
 assert.equal(own.sheetData.notes,sheetData.notes);assert.equal(own.sheetData.privateQA,sheetData.privateQA);
 assert.equal((await services.characterPortraits.read(gm,campaign,id)).dataBase64,image.dataBase64);
 assert.equal((await personal.media(gm,campaign,id,'cover')).dataBase64,image.dataBase64);
 await assert.rejects(()=>personal.media(gm,campaign,id,'source'),{status:404});
 await assert.rejects(()=>catalog.media.read(gm,id,'source'),{status:404});
 await logical.assign(player,id,null);
 assert.equal((await personal.list(gm,campaign)).some(row=>row.id===id),false);
 assert.equal((await catalog.read(player,id)).character.campaignId,null);
 // On clone ONLY: revoke current membership and prove the personal original
 // survives while all campaign reads/media/saves disappear immediately.
 await logical.assign(player,id,campaign);
 await pool.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",[gm,campaign,player]);
 await assert.rejects(()=>personal.read(player,campaign,id),{status:404});
 await assert.rejects(()=>personal.media(gm,campaign,id),{status:404});
 assert.equal((await personal.list(gm,campaign)).some(row=>row.id===id),false);
 own=(await catalog.read(player,id)).character;
 assert.equal(own.campaignId,null);assert.equal(own.ownerId,player);
 assert.equal((await catalog.media.read(player,id,'source')).dataBase64,image.dataBase64);
 await assert.rejects(()=>pool.query('SELECT * FROM hollowgate_vtt.personal_character_campaigns'),{code:'42501'});
 await catalog.archive(player,id,{revision:own.revision});
 await assert.rejects(()=>catalog.media.read(player,id,'portrait'),{status:404});
 console.log('PERSONAL_FLOW_CANDIDATE_CLONE_OK: wizard/source/cover atomic save+retry, explicit assignment, GM/player projection, own CAS, privacy, detach/revocation/archive');
}finally{await pool.end();}
