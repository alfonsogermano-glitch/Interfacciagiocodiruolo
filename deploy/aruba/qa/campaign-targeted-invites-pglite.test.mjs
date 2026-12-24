import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const sql=readFileSync(new URL('../sql/078_vtt_campaign_targeted_invites.sql',import.meta.url),'utf8');
const eventsSql=readFileSync(new URL('../sql/080_vtt_targeted_invite_notification_events.sql',import.meta.url),'utf8');
const eligibilitySql=readFileSync(new URL('../sql/081_vtt_targeted_invite_eligibility.sql',import.meta.url),'utf8');
const owner='20000000-0000-4000-8000-000000000001';
const invitee='20000000-0000-4000-8000-000000000002';
const stranger='20000000-0000-4000-8000-000000000003';
const campaign='20000000-0000-4000-8000-000000000004';
test('targeted invite reaches the inbox, accepts once and never assigns a character',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
  const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
  const db=new PGlite();
  try{
   await db.exec(`CREATE ROLE hollowgate_api_runtime;
    CREATE SCHEMA hollowgate_auth;CREATE SCHEMA hollowgate_vtt;
    CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,email text,display_name text,
     status text,email_verified_at timestamptz);
    CREATE TABLE hollowgate_vtt.campaigns(id uuid PRIMARY KEY,owner_id uuid,name text,
     description text,ruleset text,created_at timestamptz);
    CREATE TABLE hollowgate_vtt.campaign_members(campaign_id uuid,user_id uuid,
     member_role text,status text,updated_at timestamptz,
     PRIMARY KEY(campaign_id,user_id));
    REVOKE ALL ON SCHEMA hollowgate_auth,hollowgate_vtt FROM PUBLIC;
    REVOKE ALL ON ALL TABLES IN SCHEMA hollowgate_auth,hollowgate_vtt FROM PUBLIC;
    GRANT USAGE ON SCHEMA hollowgate_auth,hollowgate_vtt TO hollowgate_api_runtime;`);
    await db.exec(sql);
    await db.exec(eventsSql);
    await db.exec(eligibilitySql);
   await db.query(`INSERT INTO hollowgate_auth.users VALUES
    ($1,'owner@fixture.invalid','Proprietario','active',now()),
    ($2,'invitee@fixture.invalid','Invitato','active',now()),
    ($3,'stranger@fixture.invalid','Altro','active',now())`,[owner,invitee,stranger]);
   await db.query(`INSERT INTO hollowgate_vtt.campaigns VALUES
    ($1,$2,'Campagna QA','Descrizione','hsc',now())`,[campaign,owner]);
   await db.exec('SET ROLE hollowgate_api_runtime');
    const search=await db.query('SELECT * FROM hollowgate_vtt.list_campaign_invitees_for_campaign($1,$2,$3)',[owner,campaign,'invit']);
    assert.deepEqual(search.rows.map(row=>row.id),[invitee]);
    assert.equal(search.rows[0].eligibility,'available');
    assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_campaign_invitees_for_campaign($1,$2,$3)',[stranger,campaign,'invit'])).rows.length,0);
   const sent=await db.query('SELECT * FROM hollowgate_vtt.invite_campaign_account($1,$2,$3)',[owner,campaign,invitee]);
   assert.equal(sent.rows[0].result_status,'pending');
    assert.equal(sent.rows[0].invitee_email,'invitee@fixture.invalid');
    assert.equal((await db.query('SELECT eligibility FROM hollowgate_vtt.list_campaign_invitees_for_campaign($1,$2,$3)',[owner,campaign,'invit'])).rows[0].eligibility,'pending');
    await db.exec('RESET ROLE');
    await db.query(`INSERT INTO hollowgate_vtt.campaign_members(campaign_id,user_id,member_role,status)
     VALUES($1,$2,'player','active')`,[campaign,invitee]);
    await db.exec('SET ROLE hollowgate_api_runtime');
    assert.equal((await db.query('SELECT eligibility FROM hollowgate_vtt.list_campaign_invitees_for_campaign($1,$2,$3)',[owner,campaign,'invit'])).rows[0].eligibility,'member');
    await db.exec('RESET ROLE');
    await db.query('DELETE FROM hollowgate_vtt.campaign_members WHERE campaign_id=$1 AND user_id=$2',[campaign,invitee]);
    await db.exec('SET ROLE hollowgate_api_runtime');
    await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.invite_campaign_account($1,$2,$3)',[owner,campaign,invitee]),/already pending/i);
   const inbox=await db.query('SELECT * FROM hollowgate_vtt.list_campaign_targeted_invites($1)',[invitee]);
   assert.equal(inbox.rows.length,1);
   assert.equal(inbox.rows[0].campaign_name,'Campagna QA');
   assert.equal(inbox.rows[0].read,false);
   assert.equal((await db.query('SELECT * FROM hollowgate_vtt.list_campaign_targeted_invites($1)',[stranger])).rows.length,0);
   await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.invite_campaign_account($1,$2,$3)',[stranger,campaign,invitee]),/unauthorized/i);
   assert.equal((await db.query('SELECT * FROM hollowgate_vtt.respond_campaign_targeted_invite($1,$2,$3)',[stranger,sent.rows[0].notification_id,'accept'])).rows.length,0);
   const accepted=await db.query('SELECT * FROM hollowgate_vtt.respond_campaign_targeted_invite($1,$2,$3)',[invitee,sent.rows[0].notification_id,'accept']);
    assert.equal(accepted.rows[0].result_status,'accepted');
    assert.equal((await db.query('SELECT eligibility FROM hollowgate_vtt.list_campaign_invitees_for_campaign($1,$2,$3)',[owner,campaign,'invit'])).rows[0].eligibility,'member');
    await assert.rejects(()=>db.query('SELECT * FROM hollowgate_vtt.invite_campaign_account($1,$2,$3)',[owner,campaign,invitee]),/already in campaign/i);
   await db.exec('RESET ROLE');
   const members=await db.query('SELECT * FROM hollowgate_vtt.campaign_members');
   assert.equal(members.rows.length,1);
   assert.equal(members.rows[0].user_id,invitee);
   assert.equal((await db.query('SELECT * FROM hollowgate_vtt.respond_campaign_targeted_invite($1,$2,$3)',[invitee,sent.rows[0].notification_id,'accept'])).rows.length,0);
   await db.query('SELECT * FROM hollowgate_vtt.invite_campaign_account($1,$2,$3)',[owner,campaign,stranger]);
   const second=await db.query('SELECT * FROM hollowgate_vtt.list_campaign_targeted_invites($1)',[stranger]);
   const declined=await db.query('SELECT * FROM hollowgate_vtt.respond_campaign_targeted_invite($1,$2,$3)',[stranger,second.rows[0].notification_id,'decline']);
    assert.equal(declined.rows[0].result_status,'declined');
    assert.equal((await db.query('SELECT eligibility FROM hollowgate_vtt.list_campaign_invitees_for_campaign($1,$2,$3)',[owner,campaign,'altro'])).rows[0].eligibility,'available');
    assert.equal((await db.query('SELECT * FROM hollowgate_vtt.invite_campaign_account($1,$2,$3)',[owner,campaign,stranger])).rows[0].result_status,'pending');
   await db.exec('RESET ROLE');
   assert.equal((await db.query('SELECT count(*)::int AS count FROM hollowgate_vtt.campaign_members')).rows[0].count,1);
  }finally{await db.close();}
 });
