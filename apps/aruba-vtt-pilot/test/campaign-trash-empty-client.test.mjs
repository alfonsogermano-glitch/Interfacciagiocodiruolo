import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyArubaCampaignTrash,restoreAllArubaCampaignTrash} from '../src/campaign-notes-client.mjs';
import {noteVisibilityPolicy} from '../../../src/app/components/session/shared/noteVisibilityPolicy.mjs';
import {readFileSync} from 'node:fs';
const campaign='20000000-0000-4000-8000-000000000001';
const response=data=>({ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>data});
test('empty trash sends only campaign and explicit confirmation and verifies exact acknowledgment',async()=>{
 let call;
 const result=await emptyArubaCampaignTrash(async(path,options)=>{
  call={path,options};return response({emptied:true,campaignId:campaign,notesDeleted:2,foldersDeleted:1});
 },campaign);
 assert.equal(call.path,'/vtt/campaign-notes/trash/empty');
 assert.equal(call.options.credentials,'same-origin');
 assert.deepEqual(JSON.parse(call.options.body),{campaignId:campaign,confirmation:'EMPTY_TRASH'});
 assert.deepEqual(result,{notesDeleted:2,foldersDeleted:1});
 for(const data of [{emptied:false},{emptied:true,campaignId:campaign,notesDeleted:-1,foldersDeleted:0},
  {emptied:true,campaignId:'another',notesDeleted:0,foldersDeleted:0}]){
  await assert.rejects(()=>emptyArubaCampaignTrash(async()=>response(data),campaign));
 }
});
test('sheet menus stay mounted through pending selection and narrative actions are consumed once',()=>{
 const row=readFileSync(new URL('../src/ArubaSessionSheetRow.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(row,/menuItems\?\.length&&!disabled/);
 assert.match(row,/disabled=\{disabled\}/);
 const narrative=readFileSync(new URL('../src/ArubaNarrativeDetailPanel.tsx',import.meta.url),'utf8');
 assert.match(narrative,/onActionConsumed\?\.\(requestedAction.requestId\)/);
 const panel=readFileSync(new URL('../src/ArubaSessionCharactersPanel.tsx',import.meta.url),'utf8');
 assert.match(panel,/await transitionFinished.current/);
 assert.match(panel,/disabled:!copyEnabled/);
});
test('note menu selects an author-specific visibility axis and never uses privacy locks',()=>{
  const row=readFileSync(new URL('../../../src/app/components/session/shared/NoteListRow.tsx',import.meta.url),'utf8');
  assert.match(row,/\.\.\.\(showPrivacyAction \? \[\{/);
  assert.match(row,/\.\.\.\(showScopeAction \? \[\{/);
  assert.match(row,/handleSetNoteVisibility\(note.id/);
  assert.doesNotMatch(row,/<Lock\b/);
  assert.match(row,/Object.hasOwn\(note, 'creator_profile_id'\)/);
});
test('GM and player notes never expose both visibility commands, regardless of viewer',()=>{
 const gm={authorId:'gm',currentUserId:'gm',isGm:true,canEdit:true,hidden:false};
 assert.deepEqual(noteVisibilityPolicy(gm),{createdByGm:true,privacy:false,scope:true});
 assert.deepEqual(noteVisibilityPolicy({...gm,authorId:'player'}),
  {createdByGm:false,privacy:false,scope:false});
 assert.deepEqual(noteVisibilityPolicy({...gm,authorId:'player',currentUserId:'player',isGm:false}),
  {createdByGm:false,privacy:true,scope:false});
 assert.deepEqual(noteVisibilityPolicy({...gm,currentUserId:'player',isGm:false,canEdit:false}),
  {createdByGm:false,privacy:false,scope:false});
 assert.deepEqual(noteVisibilityPolicy({...gm,authorId:null}),
  {createdByGm:false,privacy:false,scope:false});
});
test('restore-all validates scope confirmation and counts without sending browser ownership',async()=>{
 let body;
 const result=await restoreAllArubaCampaignTrash(async(path,options)=>{
  assert.equal(path,'/vtt/campaign-notes/trash/restore-all');
  body=JSON.parse(options.body);
  return response({restored:true,campaignId:campaign,notesRestored:3,foldersRestored:2});
 },campaign);
 assert.deepEqual(body,{campaignId:campaign,confirmation:'RESTORE_ALL_TRASH'});
 assert.deepEqual(result,{notesRestored:3,foldersRestored:2});
 await assert.rejects(()=>restoreAllArubaCampaignTrash(async()=>response({
  restored:true,campaignId:campaign,notesRestored:-1,foldersRestored:0}),campaign));
 await assert.rejects(()=>restoreAllArubaCampaignTrash(async()=>response({
  restored:false,campaignId:campaign,notesRestored:0,foldersRestored:0}),campaign));
});
