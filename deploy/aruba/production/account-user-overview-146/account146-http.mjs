// Authenticated candidate checks against a disposable database clone.
import assert from 'node:assert/strict';
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const origin=process.env.AUTH_ORIGIN;
const adminId='a1420000-0000-4000-8000-000000000001';
const otherId='a1420000-0000-4000-8000-000000000002';
const adminToken='B'.repeat(43),secondToken='C'.repeat(43),otherToken='D'.repeat(43);
const tinyJpeg='/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
let ready=false;
for(let attempt=0;attempt<30&&!ready;attempt++){
 try{const response=await fetch(root+'/ready');ready=response.ok&&(await response.json()).database==='ready';}catch{}
 if(!ready)await new Promise(resolve=>setTimeout(resolve,1000));
}
assert.ok(ready,'Candidate did not become ready');
async function call(path,{method='GET',token,body,origin:explicitOrigin}={}){
 const headers={};
 if(token)headers.cookie='__Host-hg_session='+token;
 if(body!==undefined)headers['content-type']='application/json';
 if(method!=='GET')headers.origin=explicitOrigin??origin;
 const response=await fetch(root+path,{method,headers,
  body:body===undefined?undefined:JSON.stringify(body)});
 let data=null;
 try{data=await response.json();}catch{}
 return {status:response.status,data,headers:response.headers};
}
// Unauthenticated boundaries.
assert.equal((await call('/vtt/admin/users')).status,401);
assert.equal((await call('/vtt/account/profile',{method:'PATCH',body:{displayName:'X'}})).status,401);
assert.equal((await call('/vtt/account/password',{method:'POST',body:{currentPassword:'x',newPassword:'y'}})).status,401);
// The authenticated role, not an email or client claim, opens the admin surface.
const bootstrap=await call('/vtt/bootstrap',{token:adminToken});
assert.equal(bootstrap.status,200);
assert.equal(bootstrap.data.user.role,'admin');
assert.equal(bootstrap.data.capabilities.accountAdmin.read,true);
assert.equal(bootstrap.data.capabilities.accountProfile.read,true);
assert.equal((await call('/vtt/bootstrap',{token:otherToken})).data.user.role,'standard');
const listed=await call('/vtt/admin/users',{token:adminToken});
assert.equal(listed.status,200);
assert.ok(listed.data.users.some(user=>user.id===adminId&&user.role==='admin'));
assert.ok(listed.data.users.some(user=>user.id===otherId&&user.role==='standard'));
assert.ok(listed.data.users.every(user=>!('password_hash' in user)&&!('passwordHash' in user)));
const adminRow=listed.data.users.find(user=>user.id===adminId);
for(const key of ['campaigns','joinedCampaigns','characters','npcs','monsters','storageBytes'])
 assert.equal(typeof adminRow[key],'number',key);
assert.ok(adminRow.storageBytes>=0);
assert.equal((await call('/vtt/admin/users',{token:otherToken})).status,403);
assert.equal((await call(`/vtt/admin/users/${otherId}/role`,{method:'PATCH',token:adminToken,
 body:{role:'admin'},origin:'https://evil.invalid'})).status,403);
// Promotion and demotion are real, and the final administrator is protected.
assert.deepEqual((await call(`/vtt/admin/users/${otherId}/role`,{method:'PATCH',token:adminToken,
 body:{role:'admin'}})).data,{role:'admin'});
assert.equal((await call('/vtt/bootstrap',{token:otherToken})).data.user.role,'admin');
assert.deepEqual((await call(`/vtt/admin/users/${otherId}/role`,{method:'PATCH',token:adminToken,
 body:{role:'standard'}})).data,{role:'standard'});
const finalAdmin=await call(`/vtt/admin/users/${adminId}/role`,{method:'PATCH',token:adminToken,
 body:{role:'standard'}});
assert.equal(finalAdmin.status,409);
assert.match(finalAdmin.data.error,/ultimo amministratore/);
// Profile name and avatar persist; duplicate names are refused.
const renamed=await call('/vtt/account/profile',{method:'PATCH',token:adminToken,
 body:{displayName:'Account QA Admin Rinominato',avatarBase64:tinyJpeg}});
assert.equal(renamed.status,200);
assert.equal(renamed.data.user.displayName,'Account QA Admin Rinominato');
assert.ok(renamed.data.user.avatarUrl.startsWith('data:image/jpeg;base64,'));
const me=await call('/auth/me',{token:adminToken});
assert.equal(me.data.user.displayName,'Account QA Admin Rinominato');
assert.ok(me.data.user.avatarUrl.startsWith('data:image/jpeg;base64,'));
const avatar=await fetch(root+`/vtt/user-avatar/${adminId}/content`,
 {headers:{cookie:'__Host-hg_session='+adminToken}});
assert.equal(avatar.status,200);
assert.equal(avatar.headers.get('content-type'),'image/jpeg');
assert.equal((await call('/vtt/account/profile',{method:'PATCH',token:adminToken,
 body:{displayName:'Account QA Other'}})).status,409);
assert.equal((await call('/vtt/account/profile',{method:'PATCH',token:adminToken,
 body:{displayName:'X',forgedId:otherId}})).status,400);
// Password change requires the current secret and revokes the other session only.
assert.equal((await call('/vtt/account/password',{method:'POST',token:adminToken,
 body:{currentPassword:'wrong-password',newPassword:'nuova-password-142'}})).status,403);
assert.equal((await call('/vtt/account/password',{method:'POST',token:adminToken,
 body:{currentPassword:'fixture-password-142',newPassword:'nuova-password-142'}})).status,200);
assert.equal((await call('/auth/me',{token:secondToken})).status,401);
assert.equal((await call('/auth/me',{token:adminToken})).status,200);
const login=password=>call('/auth/login',{method:'POST',
 body:{email:'account145-admin@fixture.invalid',password}});
assert.equal((await login('fixture-password-142')).status,401);
const fresh=await login('nuova-password-142');
assert.equal(fresh.status,200);
assert.match(fresh.headers.get('set-cookie'),/^__Host-hg_session=/);

// Destructive deletion, only after the non-destructive checks above.
const impact=await call(`/vtt/admin/users/${otherId}/impact`,{token:adminToken});
assert.equal(impact.status,200);
assert.equal(typeof impact.data.impact.campaigns,'number');
assert.equal((await call(`/vtt/admin/users/${otherId}`,{method:'DELETE',token:adminToken,
 body:{confirmName:'Wrong'}})).status,400);
assert.equal((await call(`/vtt/admin/users/${otherId}`,{method:'DELETE',token:adminToken,
 body:{confirmName:'Account QA Other'},origin:'https://evil.invalid'})).status,403);
assert.equal((await call(`/vtt/admin/users/${otherId}`,{method:'DELETE',token:otherToken,
 body:{confirmName:'Account QA Other'}})).status,403);
assert.equal((await call(`/vtt/admin/users/${adminId}`,{method:'DELETE',token:adminToken,
 body:{confirmName:'Account QA Admin Rinominato'}})).status,400);
const removed=await call(`/vtt/admin/users/${otherId}`,{method:'DELETE',token:adminToken,
 body:{confirmName:'Account QA Other'}});
assert.equal(removed.status,200);
assert.equal(removed.data.deleted.campaignsDeleted,0);
assert.equal((await call('/vtt/admin/users',{token:adminToken})).data.users.some(user=>user.id===otherId),false);
assert.equal((await call('/auth/me',{token:otherToken})).status,401);
console.log('ACCOUNT146_CLONE_HTTP_OK: role gating, user management, profile, avatar, password and final-admin guard');
