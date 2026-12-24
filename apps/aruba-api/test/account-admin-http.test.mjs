import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
const origin='https://www.hollowgate.quest';
const cookie='__Host-hg_session='+'A'.repeat(43);
const target='22222222-2222-4222-8222-222222222222';
async function server(user,callback){
 const calls=[];
 const authHandler=createAuthHttpHandler({origin,login:async()=>{},revokeSession:async()=>{},
  getSessionUser:async()=>user,
   accountAdmin:{list:async actor=>{calls.push(['list',actor.role]);return [];},
    setRole:async(actor,id,role)=>{calls.push(['write',actor.role,id,role]);return {role};},
    setBlocked:async(actor,id,blocked)=>{calls.push(['block',actor.role,id,blocked]);return {blocked};},
   impact:async(actor,id)=>{calls.push(['impact',actor.role,id]);return {campaigns:1};},
   remove:async(actor,id,name)=>{calls.push(['delete',actor.role,id,name]);return {campaignsDeleted:1,rowsDeleted:16};}}});
 const app=createApp({checkDatabase:async()=>{},authHandler});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await callback('http://127.0.0.1:'+app.address().port,calls);}
 finally{await new Promise(resolve=>app.close(resolve));}
}
test('admin HTTP routes reject unauthenticated, standard and cross-origin writes',async()=>{
 for(const user of [null,{id:target,role:'standard'}]){
  await server(user,async(url,calls)=>{
   const headers={cookie,origin,'content-type':'application/json'};
   const expected=user?403:401;
   assert.equal((await fetch(url+'/vtt/admin/users',{headers:{cookie}})).status,expected);
    assert.equal((await fetch(url+`/vtt/admin/users/${target}/role`,{
     method:'PATCH',headers,body:'{"role":"admin"}'})).status,expected);
    assert.equal((await fetch(url+`/vtt/admin/users/${target}/block`,{
     method:'PATCH',headers,body:'{"blocked":true}'})).status,expected);
   assert.equal((await fetch(url+`/vtt/admin/users/${target}/impact`,{headers:{cookie}})).status,expected);
   assert.equal((await fetch(url+`/vtt/admin/users/${target}`,{
    method:'DELETE',headers,body:'{"confirmName":"Name"}'})).status,expected);
   assert.deepEqual(calls,[]);
  });
 }
 await server({id:target,role:'admin'},async(url,calls)=>{
  const res=await fetch(url+`/vtt/admin/users/${target}/role`,{
   method:'PATCH',headers:{cookie,origin:'https://evil.invalid','content-type':'application/json'},
   body:'{"role":"standard"}'});
  assert.equal(res.status,403);
   assert.equal((await fetch(url+`/vtt/admin/users/${target}/block`,{
    method:'PATCH',headers:{cookie,origin:'https://evil.invalid','content-type':'application/json'},
    body:'{"blocked":true}'})).status,403);
  assert.deepEqual(calls,[]);
 });
});
test('admin HTTP validates role and passes server identity rather than client claims',async()=>{
 await server({id:target,role:'admin'},async(url,calls)=>{
  assert.equal((await fetch(url+'/vtt/admin/users',{headers:{cookie}})).status,200);
  const headers={cookie,origin,'content-type':'application/json'};
  assert.equal((await fetch(url+`/vtt/admin/users/${target}/role`,{
   method:'PATCH',headers,body:'{"role":"owner"}'})).status,400);
  const res=await fetch(url+`/vtt/admin/users/${target}/role`,{
   method:'PATCH',headers,body:'{"role":"standard"}'});
   assert.equal(res.status,200);
   assert.equal((await fetch(url+`/vtt/admin/users/${target}/block`,{
    method:'PATCH',headers,body:'{"blocked":"true"}'})).status,400);
   assert.deepEqual(await (await fetch(url+`/vtt/admin/users/${target}/block`,{
    method:'PATCH',headers,body:'{"blocked":true}'})).json(),{blocked:true});
  assert.deepEqual((await (await fetch(url+`/vtt/admin/users/${target}/impact`,{headers:{cookie}})).json()).impact,{campaigns:1});
  assert.equal((await fetch(url+`/vtt/admin/users/${target}`,{
   method:'DELETE',headers,body:'{"confirmName":"Name","forged":1}'})).status,400);
  assert.deepEqual((await (await fetch(url+`/vtt/admin/users/${target}`,{
   method:'DELETE',headers,body:'{"confirmName":"Name"}'})).json()).deleted,{campaignsDeleted:1,rowsDeleted:16});
   assert.deepEqual(calls,[['list','admin'],['write','admin',target,'standard'],['block','admin',target,true],
   ['impact','admin',target],['delete','admin',target,'Name']]);
 });
});
