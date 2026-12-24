import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('dice start is post-commit, campaign-scoped, authorized and never a chat result',async()=>{
 const db=new PGlite();
 const campaign='a9800000-0000-4000-8000-000000000001';
 const otherCampaign='a9800000-0000-4000-8000-000000000002';
 const sender='a9800000-0000-4000-8000-000000000003';
 const member='a9800000-0000-4000-8000-000000000004';
 const stranger='a9800000-0000-4000-8000-000000000005';
 const id='a9800000-0000-4000-8000-000000000006';
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth; CREATE SCHEMA hollowgate_vtt;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY);
   CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY);
   CREATE TABLE hollowgate_vtt.members(user_id uuid,campaign_id uuid);
   CREATE FUNCTION hollowgate_vtt.campaign_member_role(p_user uuid,p_campaign uuid)
   RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
    SELECT 'player'::text FROM hollowgate_vtt.members
    WHERE user_id=p_user AND campaign_id=p_campaign LIMIT 1
   $$;
   INSERT INTO hollowgate_auth.users VALUES
    ('${sender}'),('${member}'),('${stranger}');
   INSERT INTO hollowgate_vtt.campaigns VALUES('${campaign}'),('${otherCampaign}');
   INSERT INTO hollowgate_vtt.members VALUES('${sender}','${campaign}'),('${member}','${campaign}');`);
  await db.exec(readFileSync(new URL('../sql/062_vtt_dice_start_events.sql',import.meta.url),'utf8'));
  const notifications=[];
  await db.listen('hollowgate_chat_changed',value=>notifications.push(value));
  const roll={id,campaignId:campaign,rollerId:sender,visibility:'public',sourceItems:[],createdAt:Date.now()};
  const write=async(user,payload=roll)=>db.query(
   'SELECT hollowgate_vtt.start_campaign_dice($1,$2,$3,$4::jsonb) AS started',
   [user,campaign,id,JSON.stringify(payload)]);
  assert.equal((await write(stranger)).rows[0].started,false);
  assert.deepEqual(notifications,[]);
  assert.equal((await write(sender,{...roll,visibility:'secret'})).rows[0].started,false);
  assert.equal((await write(sender,{...roll,rollerId:stranger})).rows[0].started,false);
  await db.exec('BEGIN');
  assert.equal((await write(sender)).rows[0].started,true);
  await db.exec('ROLLBACK');
  assert.deepEqual(notifications,[]);
  assert.equal((await write(sender)).rows[0].started,true);
  assert.deepEqual(notifications,[campaign]);
  assert.equal((await write(sender)).rows[0].started,false);
  assert.deepEqual(notifications,[campaign]);
  const list=async(user,scope)=>db.query(
   'SELECT * FROM hollowgate_vtt.list_campaign_dice_starts($1,$2)',[user,scope]);
  assert.equal((await list(member,campaign)).rows.length,1);
  assert.equal((await list(stranger,campaign)).rows.length,0);
  assert.equal((await list(member,otherCampaign)).rows.length,0);
 }finally{await db.close();}
});
