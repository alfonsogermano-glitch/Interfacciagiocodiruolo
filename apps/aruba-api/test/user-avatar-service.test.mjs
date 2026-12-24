import test from 'node:test';
import assert from 'node:assert/strict';
import {createUserAvatarService} from '../src/user-avatar-service.mjs';
const actor='a1080000-0000-4000-8000-000000000001';
const other='a1080000-0000-4000-8000-000000000002';
test('avatar read is authorized by SQL and only returns bounded image bytes',async()=>{
 const calls=[];
 const service=createUserAvatarService({pool:{query:async(sql,args)=>{
  calls.push({sql,args});
  return {rows:[{avatar_url:'data:image/jpeg;base64,/9j/AAAA'}]};
 }}});
 const value=await service.read(actor,other);
 assert.equal(value.mimeType,'image/jpeg');
 assert.deepEqual([...value.bytes],[0xff,0xd8,0xff,0,0,0]);
 assert.deepEqual(calls[0].args,[actor,other]);
 assert.match(calls[0].sql,/read_authorized_user_avatar/);
});
test('missing avatar is 404 and external images must be https',async()=>{
 const missing=createUserAvatarService({pool:{query:async()=>({rows:[]})}});
 await assert.rejects(()=>missing.read(actor,other),e=>e.status===404);
 for(const [stored,ok] of [['https://lh3.googleusercontent.com/a/x',true],['http://insecure.example/a.jpg',false],['javascript:alert(1)',false]]){
  const service=createUserAvatarService({pool:{query:async()=>({rows:[{avatar_url:stored}]})}});
  if(ok)assert.equal((await service.read(actor,other)).redirect,stored);
  else await assert.rejects(()=>service.read(actor,other));
 }
 await assert.rejects(()=>missing.read('bad',other),e=>e.status===400);
});
