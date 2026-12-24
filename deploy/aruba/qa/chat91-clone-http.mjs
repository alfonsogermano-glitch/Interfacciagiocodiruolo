import {Pool} from 'pg';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
if(!/^hg_realtime85_\d+$/.test(process.env.PGDATABASE??''))throw Error('Disposable clone required');
const pool=new Pool({host:process.env.PGHOST,port:Number(process.env.PGPORT??5432),
 user:process.env.PGUSER,database:process.env.PGDATABASE,
 password:(await readFile(process.env.POSTGRES_PASSWORD_FILE,'utf8')).trim(),max:2});
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const campaign='a8500000-0000-4000-8000-000000000003';
const player='a8500000-0000-4000-8000-000000000002';
const controllers=[],readers=[];
let stage='startup';
async function until(reader,event){
 let text='';
 for(let i=0;i<50;i++){
  const chunk=await reader.read();
  if(chunk.done)throw Error('Stream closed');
  text+=new TextDecoder().decode(chunk.value);
  if(text.includes('event: '+event+'\n'))return text;
 }
 throw Error('Event missing: '+event);
}
async function call(actor,path,method='GET',body){
 const response=await fetch(root+path,{method,signal:AbortSignal.timeout(10000),
  headers:{cookie:'__Host-hg_session='+ (actor==='gm'?'A':'B').repeat(43),
   ...(method==='GET'?{}:{origin:process.env.AUTH_ORIGIN,'content-type':'application/json'})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})});
 assert.equal(response.status,method==='POST'?201:200,`${method} ${path}`);
 return response.json();
}
try{
 const role=(await pool.query('SELECT current_user AS name,rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0];
 assert.equal(role.name,'hollowgate_auth_app');assert.equal(role.rolsuper,false);
 for(const token of ['A','B']){
  const controller=new AbortController();controllers.push(controller);
  const response=await fetch(root+`/vtt/campaigns/${campaign}/chat/presence-stream`,{
   headers:{cookie:'__Host-hg_session='+token.repeat(43)},
   signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30000)])});
  assert.equal(response.status,200);
  const reader=response.body.getReader();readers.push(reader);await until(reader,'presence');
 }
 const path=`/vtt/campaigns/${campaign}/chat`;
 stage='create public message';
 const publicMessage=await call('player',path,'POST',{kind:'message',content:'Realtime public fixture'});
 stage='await public message event';
 await until(readers[0],'chat-changed');
 assert.ok((await call('gm',path)).messages.some(row=>row.id===publicMessage.message.id));
 stage='delete public message';
 await call('gm',path+'/'+publicMessage.message.id,'DELETE');
 stage='await public deletion event';
 await until(readers[1],'chat-changed');
 assert.ok(!(await call('player',path)).messages.some(row=>row.id===publicMessage.message.id));
 stage='create private message';
 const privateMessage=await call('gm',path+'/private','POST',{recipientId:player,content:'Private fixture'});
 stage='await private message event';
 await until(readers[1],'private-chat-changed');
 assert.ok((await call('player',path+'/private')).messages.some(row=>row.id===privateMessage.message.id));
 stage='delete private message';
 await call('gm',path+'/private/'+privateMessage.message.id,'DELETE');
 stage='await private deletion event';
 await until(readers[1],'private-chat-changed');
 const inbox=(await call('player',path+'/private')).messages;
 assert.ok(!inbox.some(row=>row.id===privateMessage.message.id&&!row.deletedAt));
 console.log('CHAT91_CLONE_HTTP_OK: restricted principal, committed public/private events, message reads and deletions');
}catch(error){
 console.error('CHAT91_FAILED_STAGE: '+stage);throw error;
}finally{
 controllers.forEach(controller=>controller.abort());
 await Promise.allSettled(readers.map(reader=>reader.cancel()));await pool.end();
}
