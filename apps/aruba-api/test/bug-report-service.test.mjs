import test from 'node:test';
import assert from 'node:assert/strict';
import {createBugReportService} from '../src/bug-report-service.mjs';
const id='a1080000-0000-4000-8000-000000000001';
test('bug report is bound to the cookie user and never accepts identity from the body',async()=>{
 const calls=[];
 const service=createBugReportService({pool:{query:async(sql,args)=>{calls.push({sql,args});
  return sql.includes('insert_bug_report')?{rows:[{id:'report'}]}:{rows:[{id:'report',display_name:'GM',contact_email:null,message:'m',created_at:'2026-12-09T10:00:00Z'}]};}}});
 const user={id,displayName:'GM',email:'gm@example.org'};
 assert.deepEqual(await service.create(user,{message:'  Non si apre la mappa  '}),{id:'report',sent:true,emailStatus:'disabled'});
 assert.match(calls[0].sql,/insert_bug_report/);
 assert.deepEqual(calls[0].args,[id,'GM','gm@example.org','Non si apre la mappa']);
 await assert.rejects(()=>service.create(user,{message:'x',userId:'other'}),e=>e.status===400);
 await assert.rejects(()=>service.create(user,{message:'   '}),e=>e.status===400);
 await assert.rejects(()=>service.create(user,{message:'x'.repeat(5001)}),e=>e.status===400);
 await assert.rejects(()=>service.create({id:'bad'},{message:'x'}),e=>e.status===401);
 assert.equal((await service.list(user)).reports[0].displayName,'GM');
});
test('notification follows persistence, uses fixed recipient and report idempotency key',async()=>{
 const order=[];
 const service=createBugReportService({
  pool:{query:async()=>{order.push('stored');return {rows:[{id}]};}},
  mailer:{send:async payload=>{order.push('email');assert.equal(payload.to,'bugs@hollowgate.quest');
   assert.equal(payload.idempotencyKey,`bug-report-${id}`);
   assert.match(payload.text,/Utente: GM/);assert.match(payload.text,/Problema mappa/);}},
 });
 assert.equal((await service.create({id,displayName:'GM'},{message:'Problema mappa'})).emailStatus,'accepted');
 assert.deepEqual(order,['stored','email']);
});
test('provider failure preserves saved report and never exposes provider secrets',async()=>{
 const service=createBugReportService({
  pool:{query:async()=>({rows:[{id}]})},
  mailer:{send:async()=>{throw Error('private-provider-detail');}},
 });
 assert.deepEqual(await service.create({id},{message:'Bug'}),{id,sent:true,emailStatus:'failed'});
});
test('no notification when storage fails or input is invalid',async()=>{
 let emails=0;
 const service=createBugReportService({pool:{query:async()=>({rows:[]})},
  mailer:{send:async()=>{emails++;}}});
 await assert.rejects(()=>service.create({id},{message:'Bug'}));
 await assert.rejects(()=>service.create({id},{message:''}));
 assert.equal(emails,0);
});
