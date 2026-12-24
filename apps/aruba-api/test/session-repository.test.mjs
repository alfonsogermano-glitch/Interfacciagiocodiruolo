import test from 'node:test';
import assert from 'node:assert/strict';
import {createSessionRepository} from '../src/session-repository.mjs';
const token='x'.repeat(43);
test('session user carries the recovered legacy avatar only when present',async()=>{
 const calls=[];
 const repo=createSessionRepository({pool:{query:async(sql,args)=>{
  calls.push({sql,args});
  return {rows:[{id:'a',email:'a@example.org',display_name:'A',avatar_url:'data:image/jpeg;base64,AAAA',role:'standard'}]};
 }}});
 const user=await repo.getSessionUser(token);
 assert.equal(user.avatarUrl,'data:image/jpeg;base64,AAAA');
 assert.match(calls[0].sql,/u\.avatar_url/);
 const empty=createSessionRepository({pool:{query:async()=>({rows:[
  {id:'b',email:'b@example.org',display_name:'B',avatar_url:null,role:'admin'}]})}});
 const other=await empty.getSessionUser(token);
 assert.equal('avatarUrl' in other,false);
 assert.equal(other.role,'admin');
});
