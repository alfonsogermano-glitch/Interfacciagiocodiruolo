import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {listArubaNarrativeLocations} from '../src/client.mjs';
import {loadNarrativeDetail} from '../src/narrative-detail-loader.mjs';
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const campaign='f24f6bdd-a5f7-4521-aa16-bc0854dc5841';
const chapter='c2244c0b-4b67-45c2-901a-2b4d3f7c8c42';
const item='d2244c0b-4b67-45c2-901a-2b4d3f7c8c42';
const location='e2244c0b-4b67-45c2-901a-2b4d3f7c8c42';

test('narrative locations client uses exact authorized route and validates payloads',async()=>{
 const calls=[];
 const response={ok:true,status:200,json:async()=>({locations:[
  {id:location,campaignId:campaign,kind:'environment',name:'Sala',chapterId:chapter,parentLocationId:null},
 ]})};
 const result=await listArubaNarrativeLocations(async(url,options)=>{
  calls.push({url,options});return response;
 },campaign);
 assert.equal(calls[0].url,`/vtt/campaigns/${campaign}/locations`);
 assert.equal(calls[0].options.method,'GET');
 assert.equal(calls[0].options.credentials,'same-origin');
 assert.equal(calls[0].options.redirect,'error');
 assert.equal(result[0].name,'Sala');
 await assert.rejects(()=>listArubaNarrativeLocations(async()=>response,'bad'),/Campagna/);
 await assert.rejects(()=>listArubaNarrativeLocations(async()=>({ok:true,status:200,json:async()=>({
  locations:[{id:location,campaignId:item,name:'Sala'}],
 })}),campaign),/non valida/);
 await assert.rejects(()=>listArubaNarrativeLocations(async()=>({ok:true,status:401,json:async()=>({})}),campaign),/scaduta/);
});

test('narrative detail loader treats chapters and locations as independently authorized placement data',async()=>{
 const fetchImpl=async url=>{
  if(url.endsWith('/narrative/npcs'))return {ok:true,status:200,json:async()=>({items:[{id:item,campaignId:campaign,name:'Mara'}]})};
  if(url.endsWith('/chapters'))throw Error('chapters unavailable');
  if(url.endsWith('/locations'))return {ok:true,status:200,json:async()=>({locations:[
   {id:location,campaignId:campaign,name:'Sala',chapterId:chapter,parentLocationId:null},
  ]})};
  throw Error('unexpected '+url);
 };
 const result=await loadNarrativeDetail(fetchImpl,campaign,'npcs',item);
 assert.equal(result.item.id,item);
 assert.equal(result.placementAvailable,false);
 assert.equal(result.locationsAvailable,true);
 assert.equal(result.locations[0].name,'Sala');
 assert.match(result.chapterWarning,/Capitoli non disponibili/);
 assert.equal(result.locationWarning,null);
});

test('central PNG/Monster manager restores original cards, toolbar, pagination, drafts and full detail',()=>{
 const entity=read('ArubaNarrativeEntityManager.tsx');
 assert.match(entity,/EntityCard/);
 assert.match(entity,/EntityFilterToolbar/);
 assert.match(entity,/EntityPagination,paginateItems/);
 assert.match(entity,/EntityDetailView/);
 assert.match(entity,/ArubaNarrativeDetailPanel embedded/);
 assert.match(entity,/ArubaNarrativeImageEditor/);
 assert.match(entity,/Crea PNG/);
 assert.match(entity,/Crea Mostro/);
 assert.match(entity,/MONSTER_BASE_CATALOG/);
 assert.match(entity,/Bozza non salvata/);
 assert.match(entity,/Spendi 1 Audacia/);
 assert.match(entity,/Crea da mostro base/);
 assert.match(entity,/Cerca PNG/);
 assert.match(entity,/Cerca mostri/);
 assert.match(entity,/Usa automaticamente il capitolo attivo/);
 assert.match(entity,/In una Campagna/);
 assert.match(entity,/Elimina PNG/);
 assert.match(entity,/Elimina mostro/);
 assert.match(entity,/listArubaChapters/);
 assert.match(entity,/listArubaNarrativeLocations/);
 assert.match(entity,/saveArubaNarrativeContent/);
 assert.match(entity,/deleteArubaNarrativeContent/);
 assert.doesNotMatch(entity,/supabase/i);
});

test('central Clues/Events managers restore original layouts and environment placement',()=>{
 const world=read('ArubaNarrativeWorldManager.tsx');
 assert.match(world,/Aggiungi Indizio/);
 assert.match(world,/Nuovo Indizio/);
 assert.match(world,/Titolo indizio/);
 assert.match(world,/Descrizione dettagliata/);
 assert.match(world,/Dove si trova\?/);
 assert.match(world,/Nessun ambiente collegato/);
 assert.match(world,/Segna come Scoperto/);
 assert.match(world,/Scoperto/);
 assert.match(world,/Aggiungi Situazione/);
 assert.match(world,/Nuova Situazione/);
 assert.match(world,/Situazioni & Scelte/);
 assert.match(world,/Ambiente collegato/);
 assert.match(world,/Possibili Conseguenze/);
 assert.match(world,/Scelte Possibili/);
 assert.match(world,/listArubaNarrativeLocations/);
 assert.doesNotMatch(world,/localStorage|supabase/i);
});

test('narrative detail and original EntityDetailView expose server-verified locations',()=>{
 const detail=read('ArubaNarrativeDetailPanel.tsx');
 const view=readFileSync(new URL('../../../src/app/components/session/shared/EntityDetailView.tsx',import.meta.url),'utf8');
 assert.match(detail,/locationsAvailable/);
 assert.match(detail,/arubaNarrativeEnvironments=\{locationsAvailable\?locations:undefined\}/);
 assert.match(detail,/headerAction/);
 assert.match(view,/arubaNarrativeEnvironments\?: EntityReference\[\]/);
 assert.match(view,/setCampaignEnvironments\(arubaNarrativeEnvironments \?\? \[\]\)/);
 assert.match(view,/arubaIsolatedNarrative && !arubaEnvironmentsAvailable/);
});
