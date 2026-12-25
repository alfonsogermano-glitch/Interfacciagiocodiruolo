import test from 'node:test';
import assert from 'node:assert/strict';
import {createCampaignInviteNotificationService} from '../src/campaign-invite-notification-service.mjs';

const owner='11111111-1111-4111-8111-111111111111';
const campaign='22222222-2222-4222-8222-222222222222';
const player='33333333-3333-4333-8333-333333333333';

function serviceWith({owned=1,changed=true}={}){
 const queries=[];
 const pool={async query(sql,params){
  queries.push({sql,params});
  if(sql.includes('FROM hollowgate_vtt.campaigns WHERE id=$1 AND owner_id=$2'))
   return {rowCount:owned,rows:owned?[{owner:owner}]:[]};
  if(sql.includes('leave_joined_campaign'))return {rowCount:1,rows:[{changed}]};
  throw Error('unexpected query '+sql);
 }};
 return {service:createCampaignInviteNotificationService({pool}),queries};
}
test('owner can remove a joined player through the existing atomic leave routine',async()=>{
 const {service,queries}=serviceWith();
 assert.deepEqual(await service.removePlayer(owner,campaign,player),
  {removedPlayerId:player,campaignId:campaign});
 assert.equal(queries.length,2);
 assert.deepEqual(queries[0].params,[campaign,owner]);
 assert.deepEqual(queries[1].params,[player,campaign]);
 assert.match(queries[1].sql,/leave_joined_campaign/);
});
test('owner removal rejects non-owners, the owner itself and unavailable players',async()=>{
 await assert.rejects(()=>serviceWith().service.removePlayer(owner,campaign,owner),/Giocatore non valido/);
 await assert.rejects(()=>serviceWith({owned:0}).service.removePlayer(owner,campaign,player),/Campagna non autorizzata/);
 await assert.rejects(()=>serviceWith({changed:false}).service.removePlayer(owner,campaign,player),/Giocatore non disponibile/);
 await assert.rejects(()=>serviceWith().service.removePlayer(owner,campaign,'bad'),/Giocatore non valido/);
});
