import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('personal portrait fallback preserves campaign and member authorization',async()=>{
 const db=new PGlite();
 const gm='a9800000-0000-4000-8000-000000000011';
 const player='a9800000-0000-4000-8000-000000000012';
 const outsider='a9800000-0000-4000-8000-000000000013';
 const campaign='a9800000-0000-4000-8000-000000000014';
 const other='a9800000-0000-4000-8000-000000000015';
 const character='a9800000-0000-4000-8000-000000000016';
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,status text,email_verified_at timestamptz);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid);
   CREATE TABLE hollowgate_vtt.character_drafts(id uuid PRIMARY KEY,campaign_id uuid,owner_id uuid,status text);
   CREATE TABLE hollowgate_vtt.campaign_members(user_id uuid,campaign_id uuid,status text,member_role text);
   CREATE TABLE hollowgate_vtt.character_portraits(character_id uuid PRIMARY KEY,mime_type text,bytes bytea);
   CREATE TABLE hollowgate_vtt.personal_character_media(character_id uuid,role text,mime_type text,bytes bytea);
   INSERT INTO hollowgate_auth.users VALUES
    ('${gm}','active',now()),('${player}','active',now()),('${outsider}','active',now());
   INSERT INTO hollowgate_vtt.campaigns VALUES('${campaign}','${gm}'),('${other}','${gm}');
   INSERT INTO hollowgate_vtt.character_drafts VALUES('${character}','${campaign}','${gm}','active');
   INSERT INTO hollowgate_vtt.campaign_members VALUES('${player}','${campaign}','active','player');
   INSERT INTO hollowgate_vtt.personal_character_media VALUES
    ('${character}','portrait','image/jpeg',decode('ffd8ff','hex')),
    ('${character}','cover','image/png',decode('010203','hex'));`);
  await db.exec(readFileSync(new URL('../sql/063_vtt_character_portrait_personal_fallback.sql',import.meta.url),'utf8'));
  const read=(user,c=campaign)=>db.query(
   'SELECT mime_type,encode(bytes,\'hex\') AS image FROM hollowgate_vtt.read_authorized_character_portrait($1,$2,$3)',
   [user,c,character]);
  assert.deepEqual((await read(player)).rows,[{mime_type:'image/jpeg',image:'ffd8ff'}]);
  assert.deepEqual((await read(gm)).rows,[{mime_type:'image/jpeg',image:'ffd8ff'}]);
  assert.deepEqual((await read(outsider)).rows,[]);
  assert.deepEqual((await read(player,other)).rows,[]);
  await db.exec(`INSERT INTO hollowgate_vtt.character_portraits VALUES('${character}','image/png',decode('0102','hex'))`);
  assert.deepEqual((await read(player)).rows,[{mime_type:'image/png',image:'0102'}]);
  await db.exec(`UPDATE hollowgate_vtt.campaign_members SET status='revoked' WHERE user_id='${player}'`);
  assert.deepEqual((await read(player)).rows,[]);
  await db.exec(`UPDATE hollowgate_auth.users SET status='suspended' WHERE id='${gm}'`);
  assert.deepEqual((await read(gm)).rows,[]);
 }finally{await db.close();}
});
