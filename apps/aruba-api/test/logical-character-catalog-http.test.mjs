import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
const origin='https://www.hollowgate.quest',actor='11111111-1111-4111-8111-111111111111';
const character='22222222-2222-4222-8222-222222222222',cookie='__Host-hg_session='+'A'.repeat(43);
const characters={list:async()=>({characters:[]}),create:async()=>{},save:async()=>{},archive:async()=>{}};
const campaigns={list:async()=>({campaigns:[]}),create:async()=>{},update:async()=>{}};
async function serve(catalog,callback,personalAttachments=null){
 const logicalCharacters={list:async()=>({characters:[]}),assign:async()=>({}),...(catalog?{catalog}:{}),personalAttachments};
 const handler=createAuthHttpHandler({origin,login:async()=>{},getSessionUser:async()=>({id:actor}),revokeSession:async()=>{},
  campaigns,characters,logicalCharacters});
 const app=createApp({checkDatabase:async()=>{},authHandler:handler});app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await callback('http://127.0.0.1:'+app.address().port);}finally{await new Promise(resolve=>app.close(resolve));}
}
test('logical catalog routes/capability remain absent without explicit service wiring',async()=>{
 await serve(null,async base=>{
  assert.equal((await fetch(base+'/vtt/catalog/logical-characters',{headers:{cookie}})).status,404);
  const boot=await fetch(base+'/vtt/bootstrap',{headers:{cookie}}).then(r=>r.json());
  assert.equal(boot.capabilities.logicalCharacterCatalog,undefined);
 });
});
test('personal media routes bind session actor, enforce Origin and serve private bytes',async()=>{
 const calls=[],catalog=Object.fromEntries(['list','read','create','save','archive','duplicate'].map(name=>[name,async()=>({})]));
 catalog.media={
  wizardEnabled:true,
  saveWizard:async(...args)=>{calls.push(['wizard',...args]);return {character:{id:character}};},
  read:async(...args)=>{calls.push(['read',...args]);return {mimeType:'image/png',dataBase64:Buffer.from('test-private-image').toString('base64')};},
  save:async(...args)=>{calls.push(['save',...args]);return {stored:true};},
  savePortrait:async(...args)=>{calls.push(['bundle',...args]);return {stored:true};},
 };
 await serve(catalog,async base=>{
  const path=base+'/vtt/catalog/logical-characters/'+character+'/media/',headers={cookie,origin,'content-type':'application/json'};
  assert.equal((await fetch(path+'source')).status,401);
  assert.equal((await fetch(path+'portrait',{method:'PUT',headers:{...headers,origin:'https://foreign.invalid'},body:'{}'})).status,403);
  assert.equal((await fetch(path+'portrait?ownerId=forged',{headers})).status,400);
  assert.equal((await fetch(path+'portrait/content',{method:'PUT',headers,body:'{}'})).status,405);
  const response=await fetch(path+'portrait/content',{headers});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('vary'),'Cookie');
  assert.equal(await response.text(),'test-private-image');
  assert.equal((await fetch(path+'portrait-bundle',{method:'PUT',headers,body:'{}'})).status,200);
  const wizard=base+'/vtt/catalog/logical-characters/wizard';
  assert.equal((await fetch(wizard,{method:'POST',headers:{...headers,origin:'https://foreign.invalid'},body:'{}'})).status,403);
  assert.equal((await fetch(wizard,{method:'POST',headers,body:'{}'})).status,201);
  assert.deepEqual(calls.map(call=>call[0]),['read','bundle','wizard']);
  assert(calls.every(call=>call[1]===actor));
  assert.equal(calls.at(-1)[2],null);
 });
});
test('personal campaign sheet routes use cookie identity, explicit campaign and Origin; source cannot be shared',async()=>{
 const calls=[],catalog=Object.fromEntries(['list','read','create','save','archive','duplicate'].map(name=>[name,async()=>({})]));
 const personal={read:async(...args)=>{calls.push(['read',...args]);return {character:{id:character}};},
  save:async(...args)=>{calls.push(['save',...args]);return {character:{id:character}};},
  media:async(...args)=>{calls.push(['media',...args]);return {mimeType:'image/png',dataBase64:'aW1hZ2U='};}};
 const campaign='33333333-3333-4333-8333-333333333333';
 await serve(catalog,async base=>{
  const path=base+'/vtt/campaigns/'+campaign+'/personal-character-sheets/'+character;
  const headers={cookie,origin,'content-type':'application/json'};
  assert.equal((await fetch(path)).status,401);
  assert.equal((await fetch(path+'?ownerId=forged',{headers})).status,400);
  assert.equal((await fetch(path,{headers})).status,200);
  assert.equal((await fetch(path,{method:'PUT',headers:{...headers,origin:'https://foreign.invalid'},body:'{}'})).status,403);
  assert.equal((await fetch(path,{method:'PUT',headers,body:'{}'})).status,200);
  const media=base+'/vtt/campaigns/'+campaign+'/personal-character-media/'+character;
  assert.equal((await fetch(media+'/source',{headers})).status,400);
  const image=await fetch(media+'/portrait',{headers});
  assert.equal(image.headers.get('cache-control'),'private, no-store');
  assert.equal(image.status,200);
  assert.deepEqual(calls.map(call=>call[0]),['read','save','media']);
  assert(calls.every(call=>call[1]===actor&&call[2]===campaign&&call[3]===character));
 },personal);
});
test('logical catalog routes are cookie-bound, Origin checked and reject malformed queries before dispatch',async()=>{
 const calls=[],catalog=Object.fromEntries(['list','read','create','save','archive','duplicate'].map(name=>[name,async(...args)=>{
  calls.push({name,args});return {ok:true};}]));
 await serve(catalog,async base=>{
  const path=base+'/vtt/catalog/logical-characters',headers={cookie,origin,'content-type':'application/json'};
  assert.equal((await fetch(path)).status,401);
  assert.equal((await fetch(path+'?ownerId=forged',{headers})).status,400);
  assert.equal((await fetch(path,{headers})).status,200);
  assert.equal((await fetch(path+'/'+character,{headers})).status,200);
  assert.equal((await fetch(path+'/'+character,{method:'PUT',headers:{...headers,origin:'https://foreign.invalid'},body:'{}'})).status,403);
  assert.equal((await fetch(path+'/'+character,{method:'PUT',headers,body:'{}'})).status,200);
  assert.equal((await fetch(path+'/'+character,{method:'DELETE',headers,body:'{}'})).status,200);
  assert.equal((await fetch(path+'/'+character+'/duplicate',{method:'POST',headers,body:'{}'})).status,200);
  assert.deepEqual(calls.map(c=>c.name),['list','read','save','archive','duplicate']);
  assert.ok(calls.every(c=>c.args[0]===actor));
  const boot=await fetch(base+'/vtt/bootstrap',{headers}).then(r=>r.json());
  assert.deepEqual(boot.capabilities.logicalCharacterCatalog,{read:true,write:true});
 });
});
