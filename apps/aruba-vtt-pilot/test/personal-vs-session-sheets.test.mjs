import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

test('global Personaggi never mounts the campaign member sheet list',()=>{
 const app=read('main.tsx');
 assert.doesNotMatch(app,/<ArubaAssignedCharacterPanel|import \{ArubaAssignedCharacterPanel\}/);
 assert.match(app,/section==='characters'&&personalCatalogReady&&<ArubaOriginalCatalog/);
 assert.match(app,/section==='characters'&&!personalCatalogReady/);
 assert.match(app,/user\?\.nativeCatalogEnabled===true&&user\?\.logicalCharacterCatalogEnabled===true/);
 assert.match(app,/<ArubaPlayerSessionSheetsPanel/);
});
test('personal catalog and campaign sheet transports stay separate',()=>{
 const original=read('ArubaOriginalCatalog.tsx');
 assert.match(original,/<MyCharactersPage/);
 assert.doesNotMatch(original,/listMemberPlayerSheets|ArubaAssignedCharacterPanel/);
 assert.match(read('ArubaAssignedCharacterPanel.tsx'),/listMemberPlayerSheets/);
 assert.doesNotMatch(read('ArubaAssignedCharacterPanel.tsx'),/createCharacterDraft|createLogicalCharacterCatalog/);
});
