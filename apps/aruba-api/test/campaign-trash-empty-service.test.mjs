import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignNotesService} from '../src/campaign-notes-service.mjs';
const actor='10000000-0000-4000-8000-000000000001';
const campaign='20000000-0000-4000-8000-000000000001';
test('trash empty is absent by default and rejects malformed feature flags',()=>{
 const pool={query:async()=>({rows:[]})};
 assert.equal(createCampaignNotesService({pool}).emptyTrash,undefined);
 assert.equal(createCampaignNotesService({pool}).restoreAllTrash,undefined);
 assert.throws(()=>createCampaignNotesService({pool,trashEmptyEnabled:'true'}));
});
test('restore-all is independently enabled and performs one authorized atomic query',async()=>{
 const calls=[];
 const service=createCampaignNotesService({trashRestoreAllEnabled:true,pool:{query:async(sql,args)=>{
  calls.push({sql,args});return {rows:[{notes_restored:4,folders_restored:2}]};
 }}});
 assert.equal(service.emptyTrash,undefined);
 assert.deepEqual(await service.restoreAllTrash(actor,campaign),
  {restored:true,campaignId:campaign,notesRestored:4,foldersRestored:2});
 assert.equal(calls.length,1);
 assert.match(calls[0].sql,/restore_all_owned_campaign_trash/);
 assert.deepEqual(calls[0].args,[actor,campaign]);
 await assert.rejects(()=>service.restoreAllTrash(actor,'invalid'));
 assert.equal(calls.length,1);
 for(const rows of [[],[{notes_restored:-1,folders_restored:0}]]){
  const refused=createCampaignNotesService({trashRestoreAllEnabled:true,pool:{query:async()=>({rows})}});
  await assert.rejects(()=>refused.restoreAllTrash(actor,campaign));
 }
});
test('trash empty is one atomic authorized query with exact counts',async()=>{
 const calls=[];
 const service=createCampaignNotesService({trashEmptyEnabled:true,pool:{query:async(sql,args)=>{
  calls.push({sql,args});return {rows:[{notes_deleted:3,folders_deleted:1}]};
 }}});
 assert.deepEqual(await service.emptyTrash(actor,campaign),
  {emptied:true,campaignId:campaign,notesDeleted:3,foldersDeleted:1});
 assert.equal(calls.length,1);
 assert.match(calls[0].sql,/SELECT \* FROM hollowgate_vtt.empty_owned_campaign_trash/);
 assert.deepEqual(calls[0].args,[actor,campaign]);
 await assert.rejects(()=>service.emptyTrash(actor,'invalid'));
 assert.equal(calls.length,1);
});
test('unauthorized unsafe or malformed trash acknowledgments never report success',async()=>{
 for(const rows of [[],[{notes_deleted:-1,folders_deleted:0}],[{notes_deleted:1,folders_deleted:'0'}]]){
  const service=createCampaignNotesService({trashEmptyEnabled:true,pool:{query:async()=>({rows})}});
  await assert.rejects(()=>service.emptyTrash(actor,campaign));
 }
});
