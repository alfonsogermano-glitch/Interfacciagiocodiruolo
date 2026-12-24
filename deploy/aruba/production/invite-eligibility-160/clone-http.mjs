import assert from 'node:assert/strict';
const base='http://127.0.0.1:'+(process.env.PORT||3000);
const origin=process.env.AUTH_ORIGIN;
const owner='a1600000-0000-4000-8000-000000000001';
const invitee='a1600000-0000-4000-8000-000000000002';
const stranger='a1600000-0000-4000-8000-000000000003';
const campaign='a1600000-0000-4000-8000-000000000010';
const ownerToken='C'.repeat(43),inviteeToken='E'.repeat(43),strangerToken='F'.repeat(43);
async function call(path,{token,method='GET',body}={}){
 const headers={};
 if(token)headers.cookie='__Host-hg_session='+token;
 if(method!=='GET')headers.origin=origin;
 if(body){headers['content-type']='application/json';body=JSON.stringify(body);}
 const response=await fetch(base+path,{method,headers,body});
 let data=null;
 try{data=await response.json();}catch{}
 return {status:response.status,data};
}
let ready=false;
for(let i=0;i<30&&!ready;i++){
 try{ready=(await call('/ready')).data?.database==='ready';}catch{}
 if(!ready)await new Promise(resolve=>setTimeout(resolve,1000));
}
assert.ok(ready,'Candidate not ready');
assert.equal((await call('/vtt/campaign-invites')).status,401);
const inviteesPath=`/vtt/campaigns/${campaign}/invitees?q=invitee160`;
assert.equal((await call(inviteesPath)).status,401);
assert.equal((await call('/vtt/campaign-invitees?q=invitee160',{token:ownerToken})).status,404);
assert.equal((await call('/vtt/campaign-invites',{token:'B'.repeat(43)})).status,401);

const search=await call(inviteesPath,{token:ownerToken});
assert.equal(search.status,200);
assert.deepEqual(search.data.users.map(user=>user.id),[invitee]);
assert.equal(search.data.users[0].eligibility,'available');
assert.equal('email' in search.data.users[0],false);
const noCampaignOwner=await call(inviteesPath,{token:strangerToken});
assert.deepEqual(noCampaignOwner.data.users,[],'search is limited to campaign owners');
assert.equal((await call('/vtt/notifications/events')).status,401);
const signal=AbortSignal.timeout(12000);
const stream=await fetch(base+'/vtt/notifications/events',{
 headers:{cookie:'__Host-hg_session='+inviteeToken},signal});
assert.equal(stream.status,200);
const reader=stream.body.getReader();
assert.match(new TextDecoder().decode((await reader.read()).value),/event: notifications-changed/);

assert.equal((await call(`/vtt/campaigns/${campaign}/invite-account`,{token:strangerToken,
 method:'POST',body:{inviteeId:invitee}})).status,403,'only the campaign owner invites');
const sent=await call(`/vtt/campaigns/${campaign}/invite-account`,{token:ownerToken,
 method:'POST',body:{inviteeId:invitee}});
assert.equal(sent.status,200);
assert.equal((await call(inviteesPath,{token:ownerToken})).data.users[0].eligibility,'pending');
assert.equal((await call(`/vtt/campaigns/${campaign}/invite-account`,{token:ownerToken,
 method:'POST',body:{inviteeId:invitee}})).status,409,'cannot send a second pending invite');
assert.match(new TextDecoder().decode((await reader.read()).value),/event: notifications-changed/,
 'recipient receives the event without reloading');
await reader.cancel();
assert.equal(sent.data.invite.status,'pending');
assert.equal(sent.data.invite.inviteeId,invitee);
const inviteId=sent.data.invite.id;

const inbox=await call('/vtt/campaign-invites',{token:inviteeToken});
assert.equal(inbox.status,200);
assert.equal(inbox.data.invites.length,1);
assert.equal(inbox.data.invites[0].campaignId,campaign);
assert.equal(inbox.data.invites[0].status,'pending');
assert.equal(inbox.data.invites[0].read,false);
assert.equal((await call('/vtt/campaign-invites/read',{token:strangerToken,
 method:'POST',body:{id:inviteId}})).status,404,'only recipient reads');
assert.equal((await call('/vtt/campaign-invites/read',{token:inviteeToken,
 method:'POST',body:{id:inviteId}})).status,200);
assert.equal((await call('/vtt/campaign-invites',{token:inviteeToken})).data.invites[0].read,true);
assert.equal((await call('/vtt/campaign-invites',{token:strangerToken})).data.invites.length,0);
assert.equal((await call('/vtt/campaign-invites/respond',{token:strangerToken,
 method:'POST',body:{id:inviteId,action:'accept'}})).status,404,'only the invitee responds');
const accepted=await call('/vtt/campaign-invites/respond',{token:inviteeToken,
 method:'POST',body:{id:inviteId,action:'accept'}});
assert.equal(accepted.status,200);
assert.equal(accepted.data.invite.status,'accepted');
assert.equal((await call(inviteesPath,{token:ownerToken})).data.users[0].eligibility,'member');
assert.equal((await call(`/vtt/campaigns/${campaign}/invite-account`,{token:ownerToken,
 method:'POST',body:{inviteeId:invitee}})).status,409,'cannot invite a joined member');
assert.equal((await call('/vtt/campaign-invites/respond',{token:inviteeToken,
 method:'POST',body:{id:inviteId,action:'accept'}})).status,404,'one response per invite');
assert.equal((await call('/vtt/campaign-invites',{token:inviteeToken})).data.invites[0].status,'accepted');
const leavePath=`/vtt/campaigns/${campaign}/leave`;
assert.equal((await call(leavePath,{token:ownerToken,method:'POST',body:{}})).status,404,'owner cannot leave');
assert.equal((await call(leavePath,{token:strangerToken,method:'POST',body:{}})).status,404,'nonmember cannot leave');
assert.equal((await call(leavePath,{token:inviteeToken,method:'POST',body:{}})).status,200);
assert.equal((await call(leavePath,{token:inviteeToken,method:'POST',body:{}})).status,404,'leave only once');
assert.equal((await call('/vtt/player-campaigns',{token:inviteeToken})).data.campaigns.length,0);
assert.equal((await call(inviteesPath,{token:ownerToken})).data.users[0].eligibility,'available');

await call(`/vtt/campaigns/${campaign}/invite-account`,{token:ownerToken,
 method:'POST',body:{inviteeId:stranger}});
const second=await call('/vtt/campaign-invites',{token:strangerToken});
const declined=await call('/vtt/campaign-invites/respond',{token:strangerToken,
 method:'POST',body:{id:second.data.invites[0].id,action:'decline'}});
assert.equal(declined.data.invite.status,'declined');
assert.equal((await call(`/vtt/campaigns/${campaign}/invitees?q=stranger160`,{token:ownerToken})).data.users[0].eligibility,'available');
console.log('INVITE_ELIGIBILITY_160_CLONE_OK: member and pending statuses, duplicate 409, declined eligible, leave preserved PG');
