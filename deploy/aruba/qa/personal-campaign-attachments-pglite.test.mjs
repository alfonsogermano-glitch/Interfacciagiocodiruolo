import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {createLogicalCharacterService} from '../../../apps/aruba-api/src/logical-character-service.mjs';
import {configureLogicalCharacterCatalog} from '../../../apps/aruba-api/src/logical-character-catalog-startup.mjs';
import {configurePersonalCampaignAttachments} from '../../../apps/aruba-api/src/personal-campaign-attachment-service.mjs';
import {createCharacterService} from '../../../apps/aruba-api/src/character-service.mjs';
import {createPlayerCharacterService} from '../../../apps/aruba-api/src/player-character-service.mjs';
import {createCharacterAssignmentService} from '../../../apps/aruba-api/src/character-assignment-service.mjs';
import {createCharacterPortraitService} from '../../../apps/aruba-api/src/character-portrait-service.mjs';
import {validateOwnedCampaignPlayerSnapshot} from '../../../apps/aruba-vtt-pilot/src/campaign-player-rows.mjs';
const id=n=>'e8000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('native personal assignment: shared projection, own CAS, media privacy, detach/move/revoke without transferring PG',async()=>{
 const db=new PGlite(),dir=new URL('../sql/',import.meta.url),load=name=>db.exec(readFileSync(new URL(name,dir),'utf8'));
 try{
  for(const name of readdirSync(dir).filter(name=>/^\d{3}_.*\.sql$/.test(name)&&
   Number(name.slice(0,3))<=38&&![35,36,37].includes(Number(name.slice(0,3)))).sort())await load(name);
  for(const name of ['chapters/001_chapter_documents.sql','scenes/001_scene_documents.sql',
   'visual-assets/001_visual_assets.sql','narrative/001_narrative_content.sql',
   '039_vtt_logical_character_catalog.sql','047_vtt_player_sheet_reads.sql',
   '049_vtt_personal_character_media.sql','050_vtt_character_wizard_media.sql',
   '051_vtt_personal_campaign_attachments.sql',
   '052_vtt_assigned_member_player_sheets.sql'])await load(name);
  await db.exec('UPDATE hollowgate_vtt.personal_campaign_attachment_settings SET enabled=true WHERE singleton');
  const [gm,owner,peer,outsider,gm2]=[1,2,3,4,5].map(id);
  for(const actor of [gm,owner,peer,outsider,gm2])await db.query(
   "INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES($1,$2,'QA','active',now(),'local')",
   [actor,actor+'@attachment.invalid']);
  const campaign=(await db.query("SELECT hollowgate_vtt.create_owned_campaign($1,'Attach QA','','hsc') AS id",[gm])).rows[0].id;
  const otherCampaign=(await db.query("SELECT hollowgate_vtt.create_owned_campaign($1,'Other GM','','hsc') AS id",[gm2])).rows[0].id;
  for(const actor of [owner,peer])await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm,campaign,actor]);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",[gm2,otherCampaign,owner]);
  const pool={query:async(...args)=>{
   const result=await db.query(...args);
   return {...result,rows:result.rows.map(row=>({...row,...(row.bytes?{bytes:Buffer.from(row.bytes)}:{})}))};
  }};
  const logical=createLogicalCharacterService({pool});
  await db.exec('SET ROLE hollowgate_api_runtime');
  const catalog=await configureLogicalCharacterCatalog({flag:'true',logicalCharacters:logical,pool});
  const services={characters:createCharacterService({pool}),playerCharacters:createPlayerCharacterService({pool}),
   characterAssignments:createCharacterAssignmentService({pool}),characterPortraits:createCharacterPortraitService({pool})};
  const personal=await configurePersonalCampaignAttachments({pool,...services});
  assert(personal);
  const sheet={style:'Jock',viaggio:'Campione',ambiti:{Fisico:2},abilita:{},tratti:[],equipment:[],
   freschezza:12,notes:'PRIVATE PERSONAL STORY',gmSecret:'NEVER SHARE',customPrivate:'retain'};
  const image={revision:0,mimeType:'image/png',dataBase64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII='};
  const created=(await catalog.media.saveWizard(owner,null,{name:'Personal attach QA',ruleset:'hsc',sheetData:sheet,
   requestId:id(10),media:{portrait:image,source:image,cover:image}})).character;
  const character=created.id;
  const gmCreated=(await catalog.create(gm,{name:'GM personal',ruleset:'hsc',sheetData:sheet})).character;
  await catalog.media.savePortrait(gm,gmCreated.id,{portrait:image,source:image});
  assert.equal((await logical.assign(gm,gmCreated.id,campaign)).assignment.outcome,'assigned');
  assert.equal((await services.characterPortraits.read(peer,campaign,gmCreated.id)).dataBase64,image.dataBase64);
  await logical.assign(gm,gmCreated.id,null);
  await assert.rejects(()=>logical.assign(outsider,character,campaign),{status:403});
  assert.equal((await personal.list(gm,campaign)).length,0);
  const attached=await logical.assign(owner,character,campaign);
  assert.equal(attached.assignment.outcome,'assigned');
  const own=(await catalog.read(owner,character)).character;
  assert.equal(own.ownerId,owner);assert.equal(own.logicalOwnerId,owner);
  assert.equal(own.campaignId,campaign);assert.equal(own.revision,created.revision);
  assert.deepEqual(own.sheetData,sheet);
  assert.deepEqual(own.personalMedia,{portrait:1,source:1,cover:1});
  const gmRows=(await services.characters.list(gm,campaign)).characters;
  assert.equal(gmRows.length,1);assert.equal(gmRows[0].personalOwnerId,owner);
  assert.equal(gmRows[0].canEditPersonal,false);
  assert.equal(gmRows[0].sheetData.notes,undefined);assert.equal(gmRows[0].sheetData.gmSecret,undefined);
  const links=(await services.characterAssignments.list(gm,campaign)).assignments;
  const roster=[{userId:gm,role:'gm',displayName:'GM'},{userId:owner,role:'player',displayName:'Owner'},{userId:peer,role:'player',displayName:'Peer'}];
  const rows=validateOwnedCampaignPlayerSnapshot(roster,gmRows,gm,new Map(),
   new Map(links.map(row=>[row.characterId,row.playerId])),true,true);
  assert.equal(rows.find(row=>row.userId===owner).characters[0].id,character);
  assert.equal((await services.playerCharacters.listMemberSheets(peer,campaign)).characters[0].canEditPersonal,false);
  assert.equal((await services.playerCharacters.listMemberSheets(owner,campaign)).characters[0].canEditPersonal,true);
  await assert.rejects(()=>personal.read(peer,campaign,character),{status:404});
  await assert.rejects(()=>personal.read(gm,campaign,character),{status:404});
  const shared=await personal.read(owner,campaign,character);
  assert.equal(shared.character.sheetData.notes,undefined);
  const write={revision:1,name:'Updated personal',sheetData:{...shared.character.sheetData,
   freschezza:9,notes:'forged',gmSecret:'forged'}};
  assert.equal((await personal.save(owner,campaign,character,write)).character.personalRevision,2);
  await assert.rejects(()=>personal.save(owner,campaign,character,write),{status:409});
  await assert.rejects(()=>personal.save(peer,campaign,character,{...write,revision:2}),{status:404});
  await assert.rejects(()=>personal.save(owner,otherCampaign,character,{...write,revision:2}),{status:404});
  const after=(await catalog.read(owner,character)).character;
  assert.equal(after.sheetData.notes,sheet.notes);assert.equal(after.sheetData.gmSecret,sheet.gmSecret);
  assert.equal(after.sheetData.customPrivate,sheet.customPrivate);
  await assert.rejects(()=>catalog.save(owner,character,{name:after.name,ruleset:'hsc',revision:2,
   sheetData:{...after.sheetData,style:'Changed'}}),{status:400});
  assert.equal((await services.characterPortraits.read(peer,campaign,character)).dataBase64,image.dataBase64);
  await assert.rejects(()=>catalog.media.read(peer,character,'source'),{status:404});
  await assert.rejects(()=>personal.media(gm,campaign,character,'source'),{status:404});
  await assert.rejects(()=>personal.media(outsider,campaign,character),{status:404});
  await logical.assign(owner,character,null);
  assert.equal((await personal.list(gm,campaign)).length,0);
  assert.equal((await catalog.read(owner,character)).character.campaignId,null);
  await logical.assign(owner,character,campaign);
  await logical.assign(owner,character,otherCampaign);
  assert.equal((await personal.list(gm,campaign)).length,0);
  assert.equal((await personal.list(gm2,otherCampaign)).length,1);
  await db.exec('RESET ROLE');
  assert.equal((await db.query('SELECT campaign_id FROM hollowgate_vtt.character_drafts WHERE id=$1',[character])).rows[0].campaign_id,null);
  assert.equal((await db.query('SELECT status FROM hollowgate_vtt.campaign_members WHERE campaign_id=$1 AND user_id=$2',[campaign,owner])).rows[0].status,'active','Detach must not revoke membership');
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",[gm2,otherCampaign,owner]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  assert.equal((await personal.list(gm2,otherCampaign)).length,0);
  await assert.rejects(()=>personal.read(owner,otherCampaign,character),{status:404});
  assert.equal((await catalog.read(owner,character)).character.campaignId,null);
  assert.equal((await catalog.media.read(owner,character,'source')).dataBase64,image.dataBase64);
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.personal_character_campaigns'),/permission denied/);
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.assign_legacy_logical_character_to_campaign($1,$2,$3)',[owner,character,campaign]),/permission denied/);
  await logical.assign(owner,character,campaign);
  await db.exec('RESET ROLE');
  await db.exec('UPDATE hollowgate_vtt.personal_campaign_attachment_settings SET enabled=false WHERE singleton');
  await db.exec('SET ROLE hollowgate_api_runtime');
  assert.equal((await personal.list(gm,campaign)).length,0,'Rollback gate closes shared reads');
  assert.equal((await catalog.read(owner,character)).character.campaignId,null,'Rollback hides attachment from own catalog');
  assert.equal((await catalog.read(owner,character)).character.personalAttachment,false);
  await assert.rejects(()=>logical.assign(owner,character,campaign),{status:409});
  await assert.rejects(()=>personal.save(owner,campaign,character,{...write,revision:2}),{status:404});
  await logical.assign(owner,character,null);
  assert.equal((await catalog.read(owner,character)).character.campaignId,null);
  assert.equal((await catalog.media.read(owner,character,'source')).dataBase64,image.dataBase64);
 }finally{await db.close();}
});
