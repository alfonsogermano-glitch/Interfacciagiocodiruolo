import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const owner='11111111-1111-4111-8111-111111111111';
const item='22222222-2222-4222-8222-222222222222';
const campaign='33333333-3333-4333-8333-333333333333';
const png=Buffer.from('89504e470d0a1a0a0000000d49484452','hex');
const pngBase64=png.toString('base64');

test('native catalog hydrates, updates and deletes binary media through revisioned endpoints',async()=>{
 const compiled=await build({entryPoints:[new URL('../src/ArubaCatalogService.ts',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')],
  bundle:true,write:false,format:'esm',platform:'node'});
 const adapter=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));
 const originalFetch=globalThis.fetch,identity=globalThis.__HG_ARUBA_TOPBAR_IDENTITY__;
 let current={id:item,ownerId:owner,kind:'npcs',campaignId:campaign,status:'active',revision:1,
  name:'Mara',ruleset:'hsc',data:{description:'x'},createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',
  media:[{role:'portrait',mimeType:'image/png',updatedAt:'t1'}]};
 const calls=[];
 try{
  globalThis.__HG_ARUBA_TOPBAR_IDENTITY__={id:owner};
  globalThis.fetch=async(url,init={})=>{
   const method=init.method??'GET',path=String(url);calls.push([method,path]);
   if(method==='GET'&&path.endsWith('/media/portrait'))
    return {ok:true,json:async()=>({mimeType:'image/png',dataBase64:pngBase64,revision:current.revision})};
   if(method==='GET'&&path.startsWith('/vtt/catalog/native/npcs'))
    return {ok:true,json:async()=>({items:[current],nextCursor:null})};
   if(method==='PUT'&&path.endsWith('/media/cover')){
    const body=JSON.parse(init.body);
    current={...current,revision:current.revision+1,media:[...current.media.filter(m=>m.role!=='cover'),
     {role:'cover',mimeType:body.mimeType,updatedAt:'tcover'}]};
    return {ok:true,json:async()=>({item:current})};
   }
   if(method==='DELETE'&&path.endsWith('/media/cover')){
    const body=JSON.parse(init.body);
    assert.equal(body.revision,current.revision);
    current={...current,revision:current.revision+1,media:current.media.filter(m=>m.role!=='cover')};
    return {ok:true,json:async()=>({item:current})};
   }
   if(method==='PUT'&&path.endsWith('/npcs/'+item)){
    const body=JSON.parse(init.body);
    assert.equal('portraitImageUrl' in body.data,false);
    assert.equal('coverImageUrl' in body.data,false);
    current={...current,name:body.name,revision:current.revision+1};
    return {ok:true,json:async()=>({item:current})};
   }
   throw Error('unexpected '+method+' '+path);
  };
  const [npc]=await adapter.loadNPCsByOwner(owner);
  assert.equal(npc.portraitImageUrl,`data:image/png;base64,${pngBase64}`);
  assert.equal(calls.filter(([m,p])=>m==='GET'&&p.endsWith('/media/portrait')).length,1);
  const renamed=await adapter.saveNPC(null,{...npc,name:'Mara 2'});
  assert.equal(renamed.name,'Mara 2');
  assert.equal(renamed.portraitImageUrl,npc.portraitImageUrl);
  assert.equal(calls.filter(([,p])=>p.endsWith('/media/cover')).length,0);
  const withCover=await adapter.saveNPC(null,{...renamed,coverImageUrl:`data:image/png;base64,${pngBase64}`});
  assert.equal(withCover.coverImageUrl,`data:image/png;base64,${pngBase64}`);
  assert.equal(calls.filter(([m,p])=>m==='PUT'&&p.endsWith('/media/cover')).length,1);
  const removed=await adapter.saveNPC(null,{...withCover,coverImageUrl:''});
  assert.equal(removed.coverImageUrl,undefined);
  assert.equal(removed.portraitImageUrl,npc.portraitImageUrl);
  assert.equal(calls.filter(([m,p])=>m==='DELETE'&&p.endsWith('/media/cover')).length,1);
 }finally{globalThis.fetch=originalFetch;globalThis.__HG_ARUBA_TOPBAR_IDENTITY__=identity;}
});

test('catalog image editors and original extras cover native catalog media',()=>{
 const tab=source('src/ArubaPersonalCharacterImageTab.tsx');
 const service=source('src/ArubaCatalogService.ts');
 const vite=source('vite.config.mjs');
 assert.match(tab,/isNativeCatalogMediaEnabled/);
 assert.match(tab,/NativeCatalogImageEditor/);
 assert.match(tab,/uploadNativeCatalogMedia/);
 assert.match(tab,/removeNativeCatalogMedia/);
 assert.match(service,/async function hydrateNativeItem/);
 assert.match(service,/async function persistNativeMedia/);
 assert.match(service,/export async function uploadNativeCatalogMedia/);
 assert.match(service,/export async function removeNativeCatalogMedia/);
 assert.match(service,/stageWizardImage\(rawCover\)/);
 assert.match(service,/_lastLogicalCoverDataUrl/);
 assert.doesNotMatch(vite,/'\.\/EntityImageExtras':'ArubaEntityDependencies\.tsx'/);
 assert.match(service,/client\.deleteMedia/);
});

test('notes section order persists through the notes-order campaign document',()=>{
 const session=source('src/ArubaOriginalPanelSession.tsx');
 const sql=readFileSync(new URL('../../../deploy/aruba/sql/089_vtt_catalog_media_delete_and_notes_order.sql',import.meta.url),'utf8');
 assert.match(session,/loadCampaignDocumentOrNull/);
 assert.match(session,/saveCampaignDocument\(fetch,campaignId,'notes-order',next\)/);
 assert.match(session,/tabOrderCampaignNotes/);
 assert.match(session,/tabOrderGmNotes/);
 assert.match(session,/updateCampaign/);
 assert.doesNotMatch(session,/Ordine sezioni Note non ancora disponibile/);
 assert.match(sql,/'notes-order'/);
});

test('note duplication accepts legacy text and empty subtabs without losing content',()=>{
 const service=source('src/ArubaOriginalNoteTitleService.ts');
 assert.match(service,/function tipTapDocumentFromLegacy/);
 assert.match(service,/const rootRich=source\.content_rich\?\?tipTapDocumentFromLegacy\(source\.content\)/);
 assert.doesNotMatch(service,/Duplicazione Nota legacy non supportata/);
 assert.doesNotMatch(service,/Duplicazione sottoschede legacy non supportata/);
 assert.match(service,/contentRich:child\.contentRich/);
});
