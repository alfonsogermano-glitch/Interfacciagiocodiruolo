import assert from 'node:assert/strict';
const base='http://127.0.0.1:'+(process.env.PORT||3000);
const origin=process.env.AUTH_ORIGIN;
const admin='a1480000-0000-4000-8000-000000000001';
const player='a1480000-0000-4000-8000-000000000002';
async function call(path,{token,method='GET',body}={}){
 const headers={};
 if(token)headers.cookie='__Host-hg_session='+token;
 if(method!=='GET')headers.origin=origin;
 if(body){headers['content-type']='application/json';body=JSON.stringify(body);}
 const response=await fetch(base+path,{method,headers,body});
 let data=null;
 try{data=await response.json();}catch{}
 return {status:response.status,data};
}
let ready=false;
for(let i=0;i<30&&!ready;i++){
 try{ready=(await call('/ready')).data?.database==='ready';}catch{}
 if(!ready)await new Promise(resolve=>setTimeout(resolve,1000));
}
assert.ok(ready,'Candidate not ready');
assert.equal((await call('/vtt/admin/users')).status,401);
assert.equal((await call('/vtt/bootstrap',{token:'B'.repeat(43)})).status,200);
assert.equal((await call('/vtt/admin/users',{token:'D'.repeat(43)})).status,403);
const list=await call('/vtt/admin/users',{token:'B'.repeat(43)});
assert.equal(list.status,200);
assert.equal(list.data.users.find(user=>user.id===player).blocked,false);
assert.equal((await call(`/vtt/admin/users/${player}/block`,{token:'D'.repeat(43),
 method:'PATCH',body:{blocked:true}})).status,403);
assert.equal((await call(`/vtt/admin/users/${admin}/block`,{token:'B'.repeat(43),
 method:'PATCH',body:{blocked:true}})).status,409);
assert.equal((await call(`/vtt/admin/users/${player}/block`,{token:'B'.repeat(43),
 method:'PATCH',body:{blocked:'true'}})).status,400);
assert.equal((await call(`/vtt/admin/users/${player}/block`,{token:'B'.repeat(43),
 method:'PATCH',body:{blocked:true}})).data.blocked,true);
assert.equal((await call('/auth/me',{token:'D'.repeat(43)})).status,401);
assert.equal((await call('/auth/login',{method:'POST',
 body:{email:'block148-user@fixture.invalid',password:'wrong'}})).status,401);
const blocked=await call('/auth/login',{method:'POST',
 body:{email:'block148-user@fixture.invalid',password:'fixture-password-142'}});
assert.equal(blocked.status,403);
assert.equal(blocked.data.error,'Account momentaneamente bloccato');
assert.equal((await call('/vtt/admin/users',{token:'B'.repeat(43)})).data.users
 .find(user=>user.id===player).blocked,true);
assert.equal((await call(`/vtt/admin/users/${player}/block`,{token:'B'.repeat(43),
 method:'PATCH',body:{blocked:false}})).data.blocked,false);
assert.equal((await call('/auth/me',{token:'D'.repeat(43)})).status,200);
assert.equal((await call('/auth/login',{method:'POST',
 body:{email:'block148-user@fixture.invalid',password:'fixture-password-142'}})).status,200);
console.log('ACCOUNT_BLOCK_148_CLONE_OK: admin boundary, block, existing session, login, unblock');
