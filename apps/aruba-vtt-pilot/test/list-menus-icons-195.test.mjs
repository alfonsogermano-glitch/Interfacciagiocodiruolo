import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Schede PG list rows always show the same menu as the detail sheet',()=>{
 const panel=read('../src/ArubaSessionCharactersPanel.tsx');
 assert.match(panel,/const characterMenuItems=\(entry:CharacterEntry\)=>\[/);
 assert.match(panel,/items=\{characterMenuItems\(selectedCharacter\)\}/);
 assert.equal((panel.match(/menuItems=\{characterMenuItems\(c\)\}/g)??[]).length,2);
 assert.doesNotMatch(panel,/menuItems=\{c\.personalOwnerId\?undefined:/);
});

test('Schede PNG/monster list and detail menus share the same voices; Richiedibile is PNG-only and disabled',()=>{
 const panel=read('../src/ArubaSessionCharactersPanel.tsx');
 assert.match(panel,/const narrativeMenuItems=\(kind:'npcs'\|'monsters',entry:NarrativeEntry\)=>\[/);
 assert.match(panel,/\.\.\.\(kind==='npcs'\?\[\{[\s\S]*?label:'Richiedibile'[\s\S]*?disabled:true,tooltip:'Non disponibile per questo set di regole'/);
 assert.match(panel,/menuItems=\{narrativeMenuItems\(kind,entry\)\}/);
 assert.match(panel,/items=\{narrativeMenuItems\(selected\.kind,selectedNarrative\)\}/);
 assert.doesNotMatch(panel,/key:'requestable',icon:<Search className="h-4 w-4"\/>,label:'Richiedibile',onClick:\(\)=>\{\}/);
 assert.doesNotMatch(panel,/key:'rename',icon:<Pencil/);
});

test('Aruba source no longer imports lucide-react and sheet components use Phosphor',()=>{
 const files=['../src/ArubaSessionSheetRow.tsx','../src/ArubaSessionCharactersPanel.tsx','../src/ArubaOriginalCatalog.tsx','../../../src/app/components/FrischezzaTracker.tsx','../../../src/app/components/FoliaSpiral.tsx','../../../src/app/components/ConditionsPanel.tsx','../../../src/app/components/TurbePanel.tsx','../../../src/app/components/EquipmentPanel.tsx','../../../src/app/components/session/SessionWorkspace.tsx'];
 for(const file of files){
  const source=read(file);
  assert.doesNotMatch(source,/from ['"]lucide-react['"]/,file+' still imports lucide-react');
 }
});
