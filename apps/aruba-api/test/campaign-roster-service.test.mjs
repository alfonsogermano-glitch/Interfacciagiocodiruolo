import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignRosterService} from '../src/campaign-roster-service.mjs';
const owner='a1080000-0000-4000-8000-000000000001';
const campaign='a1080000-0000-4000-8000-000000000002';
test('roster exposes the recovered avatar only from the authorized SQL row',async()=>{
 const calls=[];
 const service=createCampaignRosterService({pool:{query:async(sql,args)=>{
  calls.push({sql,args});
  return {rows:[
   {user_id:owner,display_name:'GM',member_role:'gm',joined_at:'a',avatar_url:'data:image/jpeg;base64,AAAA'},
   {user_id:'a1080000-0000-4000-8000-000000000003',display_name:'P',member_role:'player',joined_at:'b',avatar_url:null}]};
 }}});
 const {members}=await service.list(owner,campaign);
 assert.deepEqual(calls[0].args,[owner,campaign]);
 assert.match(calls[0].sql,/list_owned_campaign_roster/);
 assert.equal(members[0].avatarUrl,`/vtt/user-avatar/${owner}/content`);
 assert.equal('avatarUrl' in members[1],false);
 await assert.rejects(()=>service.list(owner,'bad'),e=>e.status===400);
});
