import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {once} from 'node:events';
import {createApp} from '../../../apps/aruba-api/src/app.mjs';
import {createAuthHttpHandler} from '../../../apps/aruba-api/src/auth-http.mjs';
import {createCampaignChatService} from '../../../apps/aruba-api/src/campaign-chat-service.mjs';
import {Client} from 'pg';

async function database(){
 if(!process.env.HG_REALTIME_LOCAL_PG_PORT)return new PGlite();
 const port=Number(process.env.HG_REALTIME_LOCAL_PG_PORT);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local QA port');
 const config={host:'127.0.0.1',port,user:'postgres',database:'postgres',password:'isolated-realtime-qa'};
 const admin=new Client(config);await admin.connect();
 const name='realtime_qa_'+Date.now();
 await admin.query(`CREATE DATABASE ${name}`);
 config.database=name;
 const client=new Client(config);await client.connect();
 const listeners=new Set();
 return {
  query:(...args)=>client.query(...args),
  exec:sql=>client.query(sql),
  listen:async(channel,callback)=>{
   if(channel!=='hollowgate_campaign_changed')throw Error('Unexpected QA channel');
   const connection=new Client(config);await connection.connect();listeners.add(connection);
   connection.on('notification',message=>callback(message.payload));
   await connection.query('LISTEN hollowgate_campaign_changed');
   return async()=>{listeners.delete(connection);await connection.end();};
  },
  close:async()=>{
   await Promise.all([...listeners].map(connection=>connection.end()));await client.end();
   await admin.query(`DROP DATABASE ${name}`);await admin.end();
  },
 };
}

test('campaign change notifications are committed, scoped and fire for members, sheets, assignments and claims',async()=>{
 const db=await database(),dir=new URL('../sql/',import.meta.url);
 const load=name=>db.exec(readFileSync(new URL(name,dir),'utf8'));
 const ids={
  gm:'a1000000-0000-4000-8000-000000000001',
  player:'a1000000-0000-4000-8000-000000000002',
  campaign:'a1000000-0000-4000-8000-000000000003',
  character:'a1000000-0000-4000-8000-000000000004',
 };
 try{
  for(const name of readdirSync(dir).filter(name=>/^\d{3}_.*\.sql$/.test(name)&&
   Number(name.slice(0,3))<=38&&![35,36,37].includes(Number(name.slice(0,3)))).sort())await load(name);
  for(const name of ['chapters/001_chapter_documents.sql','scenes/001_scene_documents.sql',
   'visual-assets/001_visual_assets.sql','narrative/001_narrative_content.sql',
   '039_vtt_logical_character_catalog.sql','049_vtt_personal_character_media.sql',
   '051_vtt_personal_campaign_attachments.sql','chat/001_campaign_chat.sql',
   'chat/002_chat_attachments.sql'])await load(name);
  await load('057_vtt_campaign_change_events.sql');
  for(const [id,name] of [[ids.gm,'GM'],[ids.player,'Player']])
   await db.query("INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source) VALUES($1,$2,$3,'active',now(),'local')",
    [id,id+'@fixture.invalid',name]);
  await db.query("INSERT INTO hollowgate_vtt.campaigns(id,owner_id,name,ruleset) VALUES($1,$2,'Campagna','hsc')",
   [ids.campaign,ids.gm]);
  await db.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',true)",
   [ids.gm,ids.campaign,ids.player]);
  await db.query("INSERT INTO hollowgate_vtt.character_drafts(id,campaign_id,owner_id,name,sheet_data,status,available_for_players) VALUES($1,$2,$3,'PG','{}'::jsonb,'active',true)",
   [ids.character,ids.campaign,ids.gm]);
  await db.query("SELECT hollowgate_vtt.set_owned_character_player_assignment($1,$2,$3,$4)",
   [ids.gm,ids.campaign,ids.character,ids.player]);
   const notifications=[];
   let nextNotification;
   const stop=await db.listen('hollowgate_campaign_changed',payload=>{
    notifications.push(payload);nextNotification?.();nextNotification=null;
   });
   await db.exec('BEGIN');
   await db.query("UPDATE hollowgate_vtt.character_drafts SET name='Rolled back' WHERE id=$1",[ids.character]);
   await db.exec('ROLLBACK');
   assert.deepEqual(notifications,[],'rollback never emits invalidation');
   let arrived=new Promise(resolve=>{nextNotification=resolve;});
   await db.query("UPDATE hollowgate_vtt.character_drafts SET name='Committed' WHERE id=$1",[ids.character]);
   await arrived;
   assert.deepEqual(notifications,[ids.campaign],'committed changes carry only campaign ID');
   const personal='a1000000-0000-4000-8000-000000000005';
   await db.query("INSERT INTO hollowgate_vtt.character_drafts(id,owner_id,logical_owner_id,name,sheet_data,status,ruleset) VALUES($1,$2,$2,'Personal','{}'::jsonb,'active','hsc')",
    [personal,ids.player]);
   await db.query('INSERT INTO hollowgate_vtt.personal_character_campaigns(character_id,campaign_id,player_id) VALUES($1,$2,$3)',
    [personal,ids.campaign,ids.player]);
   // Drain the attachment notification before measuring a separate edit.
   if(process.env.HG_REALTIME_LOCAL_PG_PORT){
    await db.exec("SELECT 1");
    await new Promise(resolve=>setImmediate(resolve));
   }
   notifications.length=0;
   arrived=new Promise(resolve=>{nextNotification=resolve;});
   await db.query("UPDATE hollowgate_vtt.character_drafts SET name='Personal updated' WHERE id=$1",[personal]);
   await arrived;
   assert.deepEqual(notifications,[ids.campaign],'personal sheet resolves its explicit attachment');
   await stop();
   // Exercise real SQL authorization and committed notifications through the
   // actual HTTP boundary, rather than a stubbed directory or event source.
   const listeners=new Set();
   const stopEvents=await db.listen('hollowgate_campaign_changed',payload=>{
    for(const entry of listeners)if(entry.campaignId===payload)entry.callback();
   });
   const changes={subscribe(campaignId,callback){
    const entry={campaignId,callback};listeners.add(entry);
    return ()=>listeners.delete(entry);
   }};
   const chat=createCampaignChatService({pool:db,changes});
   const tokens=new Map([['A'.repeat(43),ids.gm],['B'.repeat(43),ids.player]]);
   const handler=createAuthHttpHandler({
    origin:'https://staging.hollowgate.quest',login:async()=>{},revokeSession:async()=>{},
    getSessionUser:async token=>tokens.has(token)?{id:tokens.get(token),role:'standard'}:null,
    campaigns:{list:async()=>[],create:async()=>{},update:async()=>{}},campaignChat:chat,
   });
   const app=createApp({checkDatabase:async()=>{},authHandler:handler});
   app.listen(0,'127.0.0.1');await once(app,'listening');
   const base=`http://127.0.0.1:${app.address().port}/vtt/campaigns/${ids.campaign}/chat/presence-stream`;
   const controllers=[],readers=[];
   const readUntil=async(reader,predicate)=>{
    let text='';
    for(let i=0;i<30;i++){
     const chunk=await reader.read();
     if(chunk.done)return {text,done:true};
     text+=new TextDecoder().decode(chunk.value);
     if(predicate(text))return {text,done:false};
    }
    throw Error('Expected stream event missing');
   };
   try{
    for(const token of tokens.keys()){
     const controller=new AbortController();controllers.push(controller);
     const response=await fetch(base,{headers:{cookie:`__Host-hg_session=${token}`},
      signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
     assert.equal(response.status,200);
     const reader=response.body.getReader();readers.push(reader);
     await readUntil(reader,text=>text.includes('event: presence'));
    }
    await db.query("UPDATE hollowgate_vtt.character_drafts SET name='Realtime personal edit' WHERE id=$1",[personal]);
    for(const reader of readers){
     const event=await readUntil(reader,text=>text.includes('event: campaign-changed'));
     assert.match(event.text,/event: campaign-changed\ndata: \{\}/);
    }
    await db.query("UPDATE hollowgate_vtt.campaign_members SET status='revoked' WHERE campaign_id=$1 AND user_id=$2",
     [ids.campaign,ids.player]);
    assert.equal((await readUntil(readers[1],()=>false)).done,true,'SQL revocation closes player stream');
   }finally{
    for(const controller of controllers)controller.abort();
    await Promise.allSettled(readers.map(reader=>reader.cancel()));
    app.closeAllConnections();
    await new Promise(resolve=>app.close(resolve));
    await stopEvents();
   }
  const count=(await db.query(`SELECT count(*)::int AS total FROM pg_trigger
   WHERE tgrelid IN ('hollowgate_vtt.character_drafts'::regclass,
    'hollowgate_vtt.campaign_members'::regclass,
    'hollowgate_vtt.character_player_assignments'::regclass,
    'hollowgate_vtt.character_claims'::regclass,
    'hollowgate_vtt.personal_character_campaigns'::regclass,
    'hollowgate_vtt.narrative_content_documents'::regclass)
    AND tgname LIKE 'campaign_changed_%' AND NOT tgisinternal`)).rows[0].total;
  assert.equal(count,6);
  assert.equal((await db.query(`SELECT count(*)::int AS total FROM pg_proc
   WHERE oid='hollowgate_vtt.notify_campaign_change()'::regprocedure`)).rows[0].total,1);
  assert.equal((await db.query('SELECT status FROM hollowgate_vtt.campaign_members WHERE campaign_id=$1 AND user_id=$2',
    [ids.campaign,ids.player])).rows[0].status,'revoked');
 }finally{await db.close();}
});
