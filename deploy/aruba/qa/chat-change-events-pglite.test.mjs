import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('chat invalidation commits without payload; private messages notify only the two accounts',async()=>{
 const db=new PGlite(),campaign='a9100000-0000-4000-8000-000000000001',
  sender='a9100000-0000-4000-8000-000000000002',recipient='a9100000-0000-4000-8000-000000000003';
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime;CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_vtt.campaign_chat_messages(id int,campaign_id uuid,content text);
   CREATE TABLE hollowgate_vtt.private_chat_messages(id int,campaign_id uuid,sender_id uuid,recipient_id uuid,content text);`);
  await db.exec(readFileSync(new URL('../sql/061_vtt_chat_change_events.sql',import.meta.url),'utf8'));
  const publicEvents=[],privateEvents=[];
  await db.listen('hollowgate_chat_changed',value=>publicEvents.push(value));
  await db.listen('hollowgate_private_chat_changed',value=>privateEvents.push(value));
  await db.query('INSERT INTO hollowgate_vtt.campaign_chat_messages VALUES(1,$1,$2)',[campaign,'secret body']);
  assert.deepEqual(publicEvents,[campaign]);
  publicEvents.length=0;
  await db.query('INSERT INTO hollowgate_vtt.private_chat_messages VALUES(1,$1,$2,$3,$4)',
   [campaign,sender,recipient,'private body']);
  assert.deepEqual(publicEvents,[]);
  assert.deepEqual(new Set(privateEvents),new Set([sender,recipient]));
  privateEvents.length=0;
  await db.exec('BEGIN;DELETE FROM hollowgate_vtt.private_chat_messages;ROLLBACK;');
  assert.deepEqual(privateEvents,[]);
  await db.exec('DELETE FROM hollowgate_vtt.private_chat_messages');
  assert.deepEqual(new Set(privateEvents),new Set([sender,recipient]));
 }finally{await db.close();}
});
