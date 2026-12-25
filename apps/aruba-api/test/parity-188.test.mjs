import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
import {createUnassignedCatalogService} from '../src/unassigned-catalog-service.mjs';
import {configureNativeCatalog} from '../src/native-catalog-startup.mjs';

const origin='https://staging.hollowgate.quest';
const owner='971e26ae-eecb-4f37-ad03-56b0c3000789';
const campaign='be2f1a87-b8ee-4b34-9da0-07efda11379a';
const item='aa2f1a87-b8ee-4b34-9da0-07efda11379a';
const cookie={cookie:'__Host-hg_session='+'A'.repeat(43)};
const header={...cookie,origin,'content-type':'application/json'};

test('native catalog removeMedia is CAS-scoped and uses the native delete routine',async()=>{
 const calls=[];
 const pool={query:async(sql,args)=>{
  calls.push({sql,args});
  if(sql.includes('delete_native_catalog_media'))return {rows:[{item:{
   kind:'npcs',id:item,ownerId:owner,campaignId:null,status:'active',name:'Mara',ruleset:'hsc',
   revision:3,data:{},media:[],createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'}}]};
  throw Error('Unexpected query '+sql);
 }};
 const service=createUnassignedCatalogService({pool,native:true});
 const removed=await service.removeMedia(owner,'npcs',item,'portrait',{revision:2});
 assert.equal(removed.item.revision,3);
 assert.deepEqual(removed.item.media,[]);
 assert.match(calls[0].sql,/hollowgate_vtt\.delete_native_catalog_media/);
 assert.deepEqual(calls[0].args,[owner,'npcs',item,2,'portrait']);
 await assert.rejects(()=>service.removeMedia(owner,'npcs',item,'portrait',{revision:2,role:'gm'}));
});

test('native catalog DELETE media route enforces cookie, origin, exact body and capability',async()=>{
 const calls=[];
 const catalog={
  list:async()=>({items:[],nextCursor:null}),read:async()=>({}),create:async()=>({}),save:async()=>({}),
  saveMedia:async()=>({}),readMedia:async()=>({}),duplicate:async()=>{},copyToCampaign:async()=>{},
  assign:async()=>{},archive:async()=>{},
  removeMedia:async(...args)=>{calls.push(args);return {item:{id:item,revision:3}};},
 };
 const handler=createAuthHttpHandler({
  origin,login:async()=>{},getSessionUser:async()=>({id:owner}),revokeSession:async()=>{},
  campaigns:{list:async()=>({campaigns:[]}),create:async()=>{},update:async()=>{}},
  nativeCatalog:catalog,
 });
 const server=createApp({checkDatabase:async()=>{},authHandler:handler});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const url='http://127.0.0.1:'+server.address().port+'/vtt/catalog/native/npcs/'+item+'/media/portrait';
  const body=JSON.stringify({revision:2});
  assert.equal((await fetch(url,{method:'DELETE',headers:{origin,'content-type':'application/json'},body})).status,401);
  assert.equal((await fetch(url,{method:'DELETE',headers:{...cookie,'content-type':'application/json'},body})).status,403);
  assert.equal((await fetch(url,{method:'DELETE',headers:header,body:JSON.stringify({revision:2,ownerId:owner})})).status,400);
  const ok=await fetch(url,{method:'DELETE',headers:header,body});
  assert.equal(ok.status,200);
  assert.deepEqual(await ok.json(),{item:{id:item,revision:3}});
  assert.deepEqual(calls,[[owner,'npcs',item,'portrait',{revision:2}]]);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('native startup requires media-delete SQL before enabling native catalog',async()=>{
 const calls=[];
 const configured=await configureNativeCatalog({flag:'true',authEnabled:true,campaigns:{},
  pool:{query:async (text,args)=>{calls.push({text,args});return {rows:[{ready:true}]};}}});
 assert.equal(typeof configured.nativeCatalog.removeMedia,'function');
 assert.ok(calls[0].args[0].includes('hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)'));
});
