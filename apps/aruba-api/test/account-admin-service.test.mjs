import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountAdminService,AccountAdminRejected} from '../src/account-admin-service.mjs';
const admin={id:'11111111-1111-4111-8111-111111111111',role:'admin'};
const standard={...admin,role:'standard'};
const target='22222222-2222-4222-8222-222222222222';
test('only a server-authenticated admin may list accounts or change roles',async()=>{
 const queries=[];
 const service=createAccountAdminService({pool:{query:async(sql,params)=>{
  queries.push([sql,params]);
  return {rows:sql.includes('list_admin_users')?[]:[{role:'standard'}]};
 }}});
 await assert.rejects(service.list(standard),AccountAdminRejected);
 await assert.rejects(service.setRole(standard,target,'admin'),AccountAdminRejected);
 await assert.rejects(service.setRole(admin,'bad','admin'),AccountAdminRejected);
 await assert.rejects(service.setRole(admin,target,'owner'),AccountAdminRejected);
 assert.equal(queries.length,0);
 assert.deepEqual(await service.list(admin),[]);
 const detailed=createAccountAdminService({pool:{query:async()=>({rows:[{
  id:target,user_id:target,email:'qa@example.invalid',display_name:'QA',role:'admin',
  registered_at:'2026-01-01T00:00:00Z',campaigns:'2',joined_campaigns:'1',
  characters:'3',npcs:'4',monsters:'5',storage_bytes:'1572864'}]})}});
 assert.deepEqual(await detailed.list(admin),[{id:target,email:'qa@example.invalid',displayName:'QA',
   role:'admin',registeredAt:'2026-01-01T00:00:00Z',blocked:false,campaigns:2,joinedCampaigns:1,
  characters:3,npcs:4,monsters:5,storageBytes:1572864}]);
 assert.deepEqual(await service.setRole(admin,target,'standard'),{role:'standard'});
  assert.deepEqual(queries[3][1],[admin.id,target,'standard']);
 });
test('block and unblock require an authenticated admin and validated state',async()=>{
 const calls=[];
 const service=createAccountAdminService({pool:{query:async(sql,params)=>{
  calls.push([sql,params]);return {rows:[{blocked:params[2]}]};
 }}});
 await assert.rejects(service.setBlocked(standard,target,true),AccountAdminRejected);
 await assert.rejects(service.setBlocked(admin,target,'true'),AccountAdminRejected);
 assert.deepEqual(await service.setBlocked(admin,target,true),{blocked:true});
 assert.deepEqual(await service.setBlocked(admin,target,false),{blocked:false});
 assert.deepEqual(calls.map(([,params])=>params),[[admin.id,target,true],[admin.id,target,false]]);
});
test('impact and destructive deletion are admin-only and validated',async()=>{
 const queries=[];
 const service=createAccountAdminService({pool:{query:async(sql,params)=>{
  queries.push([sql,params]);
  if(sql.includes('user_delete_impact'))return {rows:[{impact:{campaigns:1,characters:2}}]};
  return {rows:[{campaigns_deleted:'1',rows_deleted:'16'}]};
 }}});
 await assert.rejects(service.impact(standard,target),AccountAdminRejected);
 await assert.rejects(service.remove(standard,target,'Name'),AccountAdminRejected);
 await assert.rejects(service.remove(admin,'bad','Name'),AccountAdminRejected);
 await assert.rejects(service.remove(admin,target,''),AccountAdminRejected);
 assert.equal(queries.length,0);
 assert.deepEqual(await service.impact(admin,target),{campaigns:1,characters:2});
 assert.deepEqual(await service.remove(admin,target,'Name'),{campaignsDeleted:1,rowsDeleted:16});
 assert.deepEqual(queries[1][1],[admin.id,target,'Name']);
 for(const [message,status] of [
  ['Confirmation does not match',400],
  ['Cannot delete final administrator',409],
  ['Account unavailable',404],
 ]){
  const rejecting=createAccountAdminService({pool:{query:async()=>{throw Object.assign(Error(message),{code:'22023'});}}});
  await assert.rejects(rejecting.remove(admin,target,'Name'),error=>
   error instanceof AccountAdminRejected&&error.status===status&&!error.message.includes('22023'));
 }
});
test('privilege rejection and last-admin protection are not exposed as SQL internals',async()=>{
 for(const [code,message,status] of [
  ['42501','Admin role required',403],
  ['22023','Cannot remove final administrator',409],
 ]){
  const service=createAccountAdminService({pool:{query:async()=>{throw Object.assign(Error(message),{code});}}});
  await assert.rejects(service.setRole(admin,target,'standard'),error=>
   error instanceof AccountAdminRejected&&error.status===status&&!error.message.includes('SQL'));
 }
});
