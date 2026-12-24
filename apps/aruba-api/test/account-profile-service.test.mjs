import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountProfileService,AccountProfileRejected} from '../src/account-profile-service.mjs';
import {hashPassword} from '../src/password.mjs';
import {hashSessionToken} from '../src/session-token.mjs';
const user={id:'11111111-1111-4111-8111-111111111111'};
const token='A'.repeat(43);
test('profile update validates input and changes only the authenticated user',async()=>{
 const calls=[];
 const service=createAccountProfileService({pool:{query:async(sql,params)=>{
  calls.push([sql,params]);return {rows:[{changed:true}]};
 }}});
 for(const name of ['', ' '.repeat(2),'X'.repeat(101),'\u0000bad'])
  await assert.rejects(service.update(user,{displayName:name}),AccountProfileRejected);
 await assert.rejects(service.update(user,{displayName:'Valid',avatarBase64:'no image'}),AccountProfileRejected);
 assert.deepEqual(await service.update(user,{displayName:'  Name  '}),{updated:true});
 assert.deepEqual(calls[0][1],[user.id,'Name',null]);
});
test('password change requires the current credential and performs a compare-and-swap',async()=>{
 const previous=await hashPassword('existing-password-123');
 const calls=[];
 const pool={query:async(sql,params)=>{
  calls.push([sql,params]);
  return {rows:sql.includes('SELECT password_hash')?[{password_hash:previous}]:[{changed:true}]};
 }};
 const service=createAccountProfileService({pool});
 await assert.rejects(service.changePassword(user,token,{currentPassword:'wrong',newPassword:'new-password-123'}),AccountProfileRejected);
 assert.equal(calls.length,1);
 const result=await service.changePassword(user,token,{currentPassword:'existing-password-123',newPassword:'new-password-123'});
 assert.deepEqual(result,{updated:true});
 assert.equal(calls[2][1][0],user.id);
 assert.equal(calls[2][1][1],previous);
 assert.match(calls[2][1][2],/^\$argon2id\$/);
 assert.deepEqual(calls[2][1][3],hashSessionToken(token));
});
