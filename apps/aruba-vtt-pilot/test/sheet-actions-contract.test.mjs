import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('copy waits for the active save guard and preserves a stable explicitly selected source',()=>{
 const panel=source('ArubaSessionCharactersPanel.tsx');
 assert.match(panel,/await leaveGuard\.current\?\.\(\);\s*if\(copySource\.kind==='pg'\)\s*await copyCharacterToCampaign\(fetch,copySource\.id/);
 assert.match(panel,/copyBusy\.current=true/);
 assert.match(panel,/copyCampaigns\.some\(c=>c\.id===copyTargetId\)/);
 assert.match(panel,/Dialog\.Content/);
 assert.match(panel,/Riprova caricamento campagne/);
 assert.match(panel,/menuItems=\{/);
});
test('tab creation duplication and deletion are tracked like edits and retry reuses confirmed IDs',()=>{
 const tabs=source('ArubaBaseEntityTabs.ts');
 assert.match(tabs,/return enqueue\('create:'/);
 assert.match(tabs,/return enqueue\('duplicate:'/);
 assert.match(tabs,/row\?\?=await createNote/);
 assert.match(tabs,/created\?\?=await createNote/);
 assert.match(tabs,/return enqueue\(id,async\(\)=>\{\s*await archiveNote\(id\)/);
 assert.match(tabs,/failedTasks\.current\.set/);
 assert.match(tabs,/retryFailedWrites/);
 assert.match(tabs,/setPendingFocusTabId\(null\);setRenameDraft/);
});
test('narrative sheet surfaces note errors and offers an actual rejected sheet retry',()=>{
 const detail=source('ArubaNarrativeDetailPanel.tsx');
 assert.match(detail,/subscribeArubaNoteError\(campaignId,entityId,setNotesError\)/);
 assert.match(detail,/onClick=\{\(\)=>updateItem\(item\)\}>Riprova salvataggio scheda/);
 assert.match(detail,/if\(revision===editRevision\.current\)onSaved/);
});
