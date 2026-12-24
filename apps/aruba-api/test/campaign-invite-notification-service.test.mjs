import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignInviteNotificationService} from '../src/campaign-invite-notification-service.mjs';

const userId='11111111-1111-4111-8111-111111111111';
const campaignId='22222222-2222-4222-8222-222222222222';
const inviteeId='33333333-3333-4333-8333-333333333333';
const inviteId='44444444-4444-4444-8444-444444444444';

function serviceWith(handler){
 const calls=[];
 const pool={query:async(text,values)=>{calls.push({text,values});return handler(text,values);}};
 return {service:createCampaignInviteNotificationService({pool}),calls};
}

test('targeted invite results map the SQL columns and translate SQL rejections',async()=>{
 const {service,calls}=serviceWith(async text=>{
  if(text.includes('invite_campaign_account'))return {rows:[{
   notification_id:inviteId,result_campaign_id:campaignId,campaign_name:'Campagna QA',
   result_invitee_id:inviteeId,invitee_email:'invitee@example.invalid',
   invitee_display_name:'Invitato',result_created_at:'2026-12-12T18:00:00Z',result_status:'pending'}]};
  if(text.includes('respond_campaign_targeted_invite'))return {rows:[{
   notification_id:inviteId,result_campaign_id:campaignId,campaign_name:'Campagna QA',result_status:'accepted'}]};
  return {rows:[]};
 });
 const sent=await service.send(userId,campaignId,inviteeId);
 assert.deepEqual(sent.invite,{id:inviteId,campaignId,campaignName:'Campagna QA',
  inviteeId,email:'invitee@example.invalid',displayName:'Invitato',
  createdAt:'2026-12-12T18:00:00Z',status:'pending'});
 const responded=await service.respond(userId,inviteId,'accept');
 assert.deepEqual(responded.invite,{id:inviteId,campaignId,campaignName:'Campagna QA',status:'accepted'});
 assert.deepEqual(calls.map(call=>call.values),[ [userId,campaignId,inviteeId],[userId,inviteId,'accept'] ]);
});

test('short searches never query and SQL authorization errors stay client errors',async()=>{
 let queried=false;
 const {service}=serviceWith(async()=>{queried=true;const error=Error('db');error.code='42501';throw error;});
  assert.deepEqual(await service.listInvitees(userId,campaignId,' a '),{users:[]});
  assert.equal(queried,false);
  await assert.rejects(()=>service.send(userId,campaignId,inviteeId),error=>error.status===403);
  for(const [code,message] of [['P0002','campagna'],['P0003','attesa']]){
   const duplicate=serviceWith(async()=>{const error=Error('duplicate');error.code=code;throw error;}).service;
   await assert.rejects(()=>duplicate.send(userId,campaignId,inviteeId),
    error=>error.status===409&&error.message.toLowerCase().includes(message));
  }
});
test('campaign-scoped search reports membership without exposing email',async()=>{
 const {service,calls}=serviceWith(async()=>({rows:[{id:inviteeId,display_name:'Invitato',eligibility:'member'}]}));
 assert.deepEqual(await service.listInvitees(userId,campaignId,'Inv'),{
  users:[{id:inviteeId,displayName:'Invitato',eligibility:'member'}]});
 assert.deepEqual(calls[0].values,[userId,campaignId,'Inv']);
});

test('notification read and campaign leave use only the authenticated identity',async()=>{
 const {service,calls}=serviceWith(async()=>({rows:[{changed:true}]}));
 assert.deepEqual(await service.markRead(userId,inviteId),{read:true});
 assert.deepEqual(await service.leave(userId,campaignId),{leftCampaignId:campaignId});
 assert.deepEqual(calls.map(call=>call.values),[[userId,inviteId],[userId,campaignId]]);
 const denied=serviceWith(async()=>({rows:[{changed:false}]})).service;
 await assert.rejects(()=>denied.markRead(userId,inviteId),error=>error.status===404);
 await assert.rejects(()=>denied.leave(userId,campaignId),error=>error.status===404);
});
