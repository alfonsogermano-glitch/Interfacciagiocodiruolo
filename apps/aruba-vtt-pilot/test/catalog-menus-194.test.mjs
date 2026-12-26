import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Personaggi campaign PNG/monster cards expose the complete original menu',()=>{
 const catalog=read('../src/ArubaOriginalCatalog.tsx');
 const page=read('../../../src/app/components/gm/MyCharactersPage.tsx');
 assert.match(catalog,/listArubaNarrativeContent\(fetch,campaign\.id,'npcs'\)/);
 assert.match(catalog,/listArubaNarrativeContent\(fetch,campaign\.id,'monsters'\)/);
 assert.match(catalog,/campaignMonsters=\{campaignMonsters\}/);
 assert.match(catalog,/campaignItemMenu=\{campaignItemMenu\}/);
 for(const label of ['Duplica',"Copia in un'altra campagna",'Rimuovi dalla campagna','Richiedibile','Rendi invisibile ai giocatori','Elimina definitivamente'])
  assert.ok(catalog.includes(label),'missing campaign item menu label '+label);
 assert.match(catalog,/kind==='npcs'\?\[\{[\s\S]*?label:'Richiedibile'/);
 assert.match(page,/campaignMonsters\?: CampaignCatalogNpc\[\]/);
 assert.match(page,/cornerAction=\{campaignItemMenu\?\.\(item\.campaignItem\)\}/);
 assert.match(page,/campaignItems: campaignMonsters/);
});

test('Schede PNG and monster detail menus include Richiedibile',()=>{
 const panel=read('../src/ArubaSessionCharactersPanel.tsx');
 assert.match(panel,/items=\{\[[\s\S]*?label:'Rimuovi dalla campagna'[\s\S]*?label:'Richiedibile'[\s\S]*?Elimina il PNG/);
});
