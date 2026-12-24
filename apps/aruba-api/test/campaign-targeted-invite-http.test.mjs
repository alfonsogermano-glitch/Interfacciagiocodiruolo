import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp} from '../src/app.mjs';
import {createAuthHttpHandler} from '../src/auth-http.mjs';

const origin='https://staging.hollowgate.quest';
const token='A'.repeat(43);
const userId='11111111-1111-4111-8111-111111111111';
const campaignId='22222222-2222-4222-8222-222222222222';
const invitee='33333333-3333-4333-8333-333333333333';
const notification='44444444-4444-4444-8444-444444444444';
const campaigns={list:async()=>({campaigns:[]}),create:async()=>({campaign:{}}),update:async()=>({campaign:{}})};
const inviteService={rotate:async()=>{},preview:async()=>{},join:async()=>{}};
async function serve(service,fn){
 const handler=createAuthHttpHandler({origin,login:async()=>{},revokeSession:async()=>{},getSessionUser:async()=>({id:userId}),
  getSessionUser:async value=>value===token?{id:userId,role:'standard'}:null,
  campaigns,campaignInvites:inviteService,campaignInviteNotifications:service});
 const app=createApp({checkDatabase:async()=>{},authHandler:handler});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 try{await fn('http://127.0.0.1:'+app.address().port);}finally{await new Promise(resolve=>app.close(resolve));}
}
const auth={cookie:'__Host-hg_session='+token,origin};

test('invite service must be complete',()=>{
 assert.throws(()=>createAuthHttpHandler({origin,login:async()=>{},revokeSession:async()=>{},getSessionUser:async()=>({id:userId}),
  campaigns,campaignInvites:inviteService,campaignInviteNotifications:{list:async()=>{}}}),/valid service/);
});

test('search, send, list and respond use the cookie identity and reject forged bodies',async()=>{
 const calls=[];
 const service={
   listInvitees:async(user,campaign,query)=>{calls.push(['search',user,campaign,query]);return {users:[]};},
  send:async(user,campaign,inviteeId)=>{calls.push(['send',user,campaign,inviteeId]);return {invite:{id:notification,campaignId:campaign,inviteeId}};},
  list:async user=>{calls.push(['list',user]);return {invites:[]};},
   respond:async(user,id,action)=>{calls.push(['respond',user,id,action]);return {invite:{id,campaignId:campaignId,status:action==='accept'?'accepted':'declined'}};},
   markRead:async(user,id)=>{calls.push(['read',user,id]);return {read:true};},
   leave:async(user,id)=>{calls.push(['leave',user,id]);return {leftCampaignId:id};},
 };
 await serve(service,async base=>{
   const search=base+'/vtt/campaigns/'+campaignId+'/invitees';
   assert.equal((await fetch(search+'?q=anno')).status,401);
   assert.equal((await fetch(search+'?x=anno',{headers:auth})).status,400);
   assert.equal((await fetch(base+'/vtt/campaign-invitees?q=anno',{headers:auth})).status,404);
   assert.deepEqual((await (await fetch(search+'?q=anno',{headers:auth})).json()).users,[]);
  const send=base+'/vtt/campaigns/'+campaignId+'/invite-account';
  assert.equal((await fetch(send,{method:'POST',headers:{...auth,'content-type':'application/json'},body:'{}'})).status,400);
  assert.equal((await fetch(send,{method:'POST',headers:{...auth,origin:'https://evil.invalid'},
   json:'{}'})).status,403);
  const sent=await fetch(send,{method:'POST',headers:{...auth,'content-type':'application/json'},
   body:JSON.stringify({inviteeId:invitee})});
  assert.equal(sent.status,200);
  assert.equal((await sent.json()).invite.id,notification);
  assert.equal((await fetch(send,{method:'POST',headers:{...auth,'content-type':'application/json'},
   body:JSON.stringify({inviteeId:invitee,ownerId:userId})})).status,400);
  assert.equal((await fetch(base+'/vtt/campaign-invites',{headers:auth})).status,200);
  const respond=base+'/vtt/campaign-invites/respond';
  assert.equal((await fetch(respond,{method:'POST',headers:{...auth,'content-type':'application/json'},
   body:JSON.stringify({id:notification,action:'accept'})})).status,200);
  assert.equal((await fetch(respond,{method:'POST',headers:{...auth,'content-type':'application/json'},
   body:JSON.stringify({id:notification,action:'accept',userId})})).status,400);
   assert.equal((await fetch(respond,{method:'POST',headers:{...auth,origin:'https://evil.invalid','content-type':'application/json'},
    body:JSON.stringify({id:notification,action:'accept'})})).status,403);
   const read=base+'/vtt/campaign-invites/read';
   const leave=base+'/vtt/campaigns/'+campaignId+'/leave';
   assert.equal((await fetch(read,{method:'POST',headers:{...auth,'content-type':'application/json'},
    body:JSON.stringify({id:notification})})).status,200);
   assert.equal((await fetch(read,{method:'POST',headers:{...auth,origin:'https://evil.invalid','content-type':'application/json'},
    body:JSON.stringify({id:notification})})).status,403);
   assert.equal((await fetch(leave,{method:'POST',headers:{...auth,'content-type':'application/json'},body:'{}'})).status,200);
   assert.equal((await fetch(leave,{method:'POST',headers:{...auth,'content-type':'application/json'},
    body:JSON.stringify({userId:invitee})})).status,400);
 });
 assert.deepEqual(calls,[
   ['search',userId,campaignId,'anno'],['send',userId,campaignId,invitee],['list',userId],
   ['respond',userId,notification,'accept'],
   ['read',userId,notification],['leave',userId,campaignId],
 ]);
});
