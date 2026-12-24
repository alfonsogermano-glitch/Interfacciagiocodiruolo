import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';
const origin='https://www.hollowgate.quest',token='A'.repeat(43);
async function server(user,callback){
 const calls=[];
 const authHandler=createAuthHttpHandler({origin,login:async()=>{},revokeSession:async()=>{},
  getSessionUser:async()=>user,accountProfile:{
   update:async(actor,body)=>{calls.push(['update',actor,body]);return {updated:true};},
   changePassword:async(actor,session,body)=>{calls.push(['password',actor,session,body]);return {updated:true};},
  }});
 const app=createApp({checkDatabase:async()=>{},authHandler});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await callback('http://127.0.0.1:'+app.address().port,calls);}
 finally{await new Promise(resolve=>app.close(resolve));}
}
test('profile and password writes require a session and exact origin',async()=>{
 for(const user of [null,{id:'verified',role:'standard'}]){
  await server(user,async(url,calls)=>{
   for(const [path,method,body] of [
    ['/vtt/account/profile','PATCH',JSON.stringify({displayName:'New'})],
    ['/vtt/account/password','POST',JSON.stringify({currentPassword:'x',newPassword:'y'})],
   ]){
    const r=await fetch(url+path,{method,headers:{cookie:'__Host-hg_session='+token,
     'content-type':'application/json',origin:'https://evil.invalid'},body});
    assert.equal(r.status,403);
   }
   assert.deepEqual(calls,[]);
  });
 }
});
test('account identity comes from the cookie session, never the request body',async()=>{
 const user={id:'verified',role:'standard',displayName:'Changed'};
 await server(user,async(url,calls)=>{
  const headers={cookie:'__Host-hg_session='+token,origin,'content-type':'application/json'};
  const profile=await fetch(url+'/vtt/account/profile',{method:'PATCH',headers,
   body:JSON.stringify({displayName:'Changed',id:'forged'})});
  assert.equal(profile.status,400);
  const updated=await fetch(url+'/vtt/account/profile',{method:'PATCH',headers,
   body:JSON.stringify({displayName:'Changed'})});
  assert.equal(updated.status,200);
  const password=await fetch(url+'/vtt/account/password',{method:'POST',headers,
   body:JSON.stringify({currentPassword:'old',newPassword:'new'})});
  assert.equal(password.status,200);
  assert.deepEqual(calls,[['update',user,{displayName:'Changed'}],
   ['password',user,token,{currentPassword:'old',newPassword:'new'}]]);
 });
});
