// Run only against a fresh disposable PostgreSQL container on loopback.
// SQL 082/083 and the staging schema must already be installed.
import assert from 'node:assert/strict';
import pg from '../../../apps/aruba-api/node_modules/pg/lib/index.js';
import {once} from 'node:events';
import {createApp} from '../../../apps/aruba-api/src/app.mjs';
import {createAuthHttpHandler} from '../../../apps/aruba-api/src/auth-http.mjs';
import {createCampaignService} from '../../../apps/aruba-api/src/campaign-service.mjs';
import {createCampaignNotesService} from '../../../apps/aruba-api/src/campaign-notes-service.mjs';

const config={host:'127.0.0.1',port:15432,database:'hollowgate_test',
 user:'postgres',password:'ci-only-password'};
const admin=new pg.Client(config),listener=new pg.Client(config),pool=new pg.Pool({...config,max:4});
let server=null;
const runtime={async query(sql,args){
 const connection=await pool.connect();
 try{await connection.query('SET ROLE hollowgate_api_runtime');return await connection.query(sql,args);}
 finally{connection.release();}
}};
const ids=[crypto.randomUUID(),crypto.randomUUID(),crypto.randomUUID()];
const [gm,player,outsider]=ids;
const save=(actor,campaign,note,revision,title)=>runtime.query(
 'SELECT hollowgate_vtt.save_member_campaign_note_if_revision($1,$2,$3,$4,$5,$6::jsonb,$7,$8) AS revision',
 [actor,campaign,note,revision,title,JSON.stringify({type:'doc',content:[
  {type:'paragraph',content:[{type:'text',text:title}]}]}),0,'all']);
try{
 await admin.connect();
 const address=await admin.query('SELECT current_database() AS database,inet_server_port() AS port');
 assert.equal(address.rows[0].database,'hollowgate_test');
 assert.equal(address.rows[0].port,5432);
 const existing=await admin.query(`SELECT
  (SELECT count(*)::integer FROM hollowgate_auth.users) AS users,
  (SELECT count(*)::integer FROM hollowgate_vtt.campaigns) AS campaigns`);
 assert.deepEqual(existing.rows,[{users:0,campaigns:0}],'refusing nonempty database');
 for(const [index,id] of ids.entries())await admin.query(
  `INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at,source)
   VALUES($1,$2,$3,'active',now(),'local')`,
  [id,`note-revision-${index}-${id}@example.invalid`,['GM','Player','Outsider'][index]]);
 const campaign=(await createCampaignService({pool:runtime}).create(gm,{
  name:'Concorrenza Note sintetica',description:'SQL guarded save',ruleset:'hsc'})).campaign;
 await admin.query('SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,$4,true)',
  [gm,campaign.id,player,'player']);
 const notes=createCampaignNotesService({pool:runtime});
 const note=(await notes.create(player,campaign.id,{
  title:'Nota condivisa sintetica',parentId:null,scope:'shared'})).note;
 const revision=await runtime.query(
  'SELECT hollowgate_vtt.member_campaign_note_revision($1,$2,$3) AS revision',
  [gm,campaign.id,note.id]);
 assert.equal(revision.rows[0].revision,'0');
 assert.equal((await runtime.query(
  'SELECT hollowgate_vtt.member_campaign_note_revision($1,$2,$3) AS revision',
  [outsider,campaign.id,note.id])).rows[0].revision,null);
 await listener.connect();
 await listener.query('LISTEN hollowgate_campaign_changed');
 await listener.query('LISTEN qa_note_revision_barrier');
 const notifications=[];
 listener.on('notification',event=>{
  if(event.channel==='hollowgate_campaign_changed')notifications.push(event.payload);
 });
 const attempted=await Promise.allSettled([
  save(gm,campaign.id,note.id,'0','GM salva per primo'),
  save(player,campaign.id,note.id,'0','Player salva per primo')]);
 assert.equal(attempted.filter(result=>result.status==='fulfilled').length,1);
 assert.equal(attempted.filter(result=>result.status==='rejected').length,1);
 assert.equal(attempted.find(result=>result.status==='rejected').reason.code,'HG001');
 assert.equal(attempted.find(result=>result.status==='fulfilled').value.rows[0].revision,'1');
 const barrier=new Promise(resolve=>{
  const seen=event=>{
   if(event.channel==='qa_note_revision_barrier'){
    listener.off('notification',seen);resolve();
   }
  };
  listener.on('notification',seen);
 });
 await admin.query("SELECT pg_notify('qa_note_revision_barrier','after-writes')");
 await Promise.race([barrier,new Promise((_,reject)=>setTimeout(
  ()=>reject(Error('PostgreSQL notification barrier timed out')),3000))]);
 assert.deepEqual(notifications,[campaign.id],
  'only the winning transaction may publish one content-free invalidation');
 const winner=(await notes.listForMember(player,campaign.id)).notes.find(row=>row.id===note.id);
 assert.equal(winner.title,attempted[0].status==='fulfilled'?'GM salva per primo':'Player salva per primo');
 assert.equal((await admin.query('SELECT edit_revision FROM hollowgate_vtt.campaign_notes WHERE id=$1',
  [note.id])).rows[0].edit_revision,'1');
 const guardedNotes=createCampaignNotesService({pool:runtime,revisionGuardEnabled:true});
 const protectedNote=(await guardedNotes.listForMember(player,campaign.id)).notes.find(row=>row.id===note.id);
 assert.equal(protectedNote.revision,'1');
 const origin='https://staging.hollowgate.quest',token='R'.repeat(43);
 server=createApp({checkDatabase:async()=>{},authHandler:createAuthHttpHandler({
  origin,login:async()=>{},revokeSession:async()=>{},
  getSessionUser:async input=>input===token?{id:gm,role:'standard'}:null,
  campaigns:createCampaignService({pool:runtime}),campaignNotes:guardedNotes,
 })});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url=`http://127.0.0.1:${server.address().port}/vtt/campaign-notes/${note.id}`;
 const headers={cookie:'__Host-hg_session='+token,origin,'content-type':'application/json'};
 const stale=await fetch(url,{method:'PATCH',headers,body:JSON.stringify({
  campaignId:campaign.id,title:'Non salvare',contentRich:null,position:0,visibility:'all',revision:'0'})});
 assert.equal(stale.status,409);
 assert.equal((await stale.json()).code,'NOTE_REVISION_CONFLICT');
 assert.equal((await guardedNotes.listForMember(player,campaign.id)).notes.find(row=>row.id===note.id).title,winner.title);
 const success=await fetch(url,{method:'PATCH',headers,body:JSON.stringify({
  campaignId:campaign.id,title:'Confermato via HTTP',contentRich:null,position:0,visibility:'all',revision:'1'})});
 assert.equal(success.status,200);
 assert.deepEqual(await success.json(),{savedId:note.id,revision:'2'});
 await new Promise(resolve=>server.close(resolve));server=null;
 const denied=await save(outsider,campaign.id,note.id,'1','Tentativo esterno');
 assert.equal(denied.rows[0].revision,null);
 assert.equal((await notes.listForMember(player,campaign.id)).notes.find(row=>row.id===note.id).title,'Confermato via HTTP');
 await admin.query('SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,$4,false)',
  [gm,campaign.id,player,'player']);
 const revoked=await save(player,campaign.id,note.id,'1','Dopo revoca');
 assert.equal(revoked.rows[0].revision,null);
 assert.equal((await runtime.query(
  'SELECT hollowgate_vtt.member_campaign_note_revision($1,$2,$3) AS revision',
  [player,campaign.id,note.id])).rows[0].revision,null);
 console.log('CAMPAIGN_NOTE_REVISION_POSTGRES_PASS: concurrent SQL writers, one revision conflict and one post-commit event; guarded HTTP PATCH returns 409 for stale revision and 200 with the next revision for current data; privacy and revocation preserved.');
}finally{
 if(server)await new Promise(resolve=>server.close(resolve)).catch(()=>{});
 await listener.end().catch(()=>{});
 await pool.end().catch(()=>{});
 await admin.end().catch(()=>{});
}
