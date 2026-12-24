import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('private session chat is visible only to participants and stops on revocation',async()=>{
 const db=new PGlite();
 const [gm,recipient,third,outsider,campaign,other,message,blocked]=
  Array.from({length:8},(_,index)=>`a9700000-0000-4000-8000-${String(index+1).padStart(12,'0')}`);
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,display_name text,status text,email_verified_at timestamptz);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid);
   CREATE TABLE hollowgate_vtt.campaign_notes(id uuid PRIMARY KEY,title text,content_rich jsonb,
    parent_note_id uuid,position integer,visibility text,campaign_id uuid,status text,
    creator_id uuid,created_at timestamptz);`);
  await db.exec(readFileSync(new URL('../sql/016_vtt_campaign_members.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../sql/chat/001_campaign_chat.sql',import.meta.url),'utf8'));
  await db.query(`INSERT INTO hollowgate_auth.users VALUES
   ($1,'GM','active',now()),($2,'Destinatario','active',now()),
   ($3,'Terzo','active',now()),($4,'Estraneo','active',now())`,
   [gm,recipient,third,outsider]);
  await db.query('INSERT INTO hollowgate_vtt.campaigns VALUES($1,$2),($3,$2)',[campaign,gm,other]);
  for(const person of [recipient,third])
   await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",
    [gm,campaign,person]);
  await db.exec('GRANT USAGE ON SCHEMA hollowgate_vtt TO hollowgate_api_runtime;SET ROLE hollowgate_api_runtime');
  const send=(actor,id,peer,c=campaign)=>db.query(
   "SELECT hollowgate_vtt.insert_private_chat($1,$2,$3,$4,'message','Segreto',NULL) AS id",
   [actor,c,id,peer]);
  const list=(actor,c=campaign)=>db.query(
   'SELECT id FROM hollowgate_vtt.list_private_chat($1,$2,NULL)',[actor,c]);
  assert.equal((await send(gm,message,recipient)).rows[0].id,message);
  assert.deepEqual((await list(gm)).rows,[{id:message}]);
  assert.deepEqual((await list(recipient)).rows,[{id:message}]);
  assert.deepEqual((await list(third)).rows,[],'other active campaign member cannot read private chat');
  assert.deepEqual((await list(outsider)).rows,[]);
  assert.deepEqual((await list(recipient,other)).rows,[]);
  assert.equal((await send(third,blocked,outsider)).rows[0].id,null,
   'cannot send to an outsider');
  assert.equal((await send(third,blocked,recipient,other)).rows[0].id,null,
   'cannot send across campaigns without membership');
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',false)",
   [gm,campaign,recipient]);
  assert.deepEqual((await list(recipient)).rows,[],'revoked recipient loses its inbox');
  assert.equal((await send(gm,blocked,recipient)).rows[0].id,null,
   'cannot send to a revoked recipient');
  assert.deepEqual((await list(gm)).rows,[{id:message}],
   'GM audit history remains available to the sender');
  await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.private_chat_messages'),
   /permission denied/);
 }finally{await db.close();}
});
