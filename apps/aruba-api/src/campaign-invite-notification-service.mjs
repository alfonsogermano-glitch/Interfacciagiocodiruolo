import {CampaignRejected} from './campaign-service.mjs';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identity=value=>{
 if(typeof value!=='string'||!UUID.test(value))throw new CampaignRejected('Utente non valido',401);
 return value;
};
const id=(value,label)=>{
 if(typeof value!=='string'||!UUID.test(value))throw new CampaignRejected(label+' non valido',400);
 return value;
};
// SQL keeps its own authorization rules; translate their error codes to HTTP
// rejections instead of leaking an internal 500.
const reject=error=>{
 if(error?.code==='42501')return new CampaignRejected('Campagna non autorizzata',403);
  if(error?.code==='22023')return new CampaignRejected('Invito non valido',400);
  if(error?.code==='P0002')return new CampaignRejected('Account già in Campagna',409);
  if(error?.code==='P0003')return new CampaignRejected('Invito già in attesa',409);
 return error;
};
export function createCampaignInviteNotificationService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 const run=async (text,values)=>{
  try{return await pool.query(text,values);}
  catch(error){throw reject(error);}
 };
 return {
   async listInvitees(actorId,campaignId,query){
    const user=identity(actorId);
    const campaign=id(campaignId,'Campagna');
   if(typeof query!=='string'||query.length>100)throw new CampaignRejected('Ricerca non valida',400);
   const trimmed=query.trim();
   if(trimmed.length<2)return {users:[]};
   const {rows}=await run(
     'SELECT id,display_name,eligibility FROM hollowgate_vtt.list_campaign_invitees_for_campaign($1,$2,$3)',
     [user,campaign,trimmed]);
    return {users:rows.map(row=>({id:row.id,displayName:row.display_name,
     eligibility:row.eligibility}))};
  },
  async send(actorId,campaignId,inviteeId){
   const user=identity(actorId);
   const {rows}=await run(
    'SELECT * FROM hollowgate_vtt.invite_campaign_account($1,$2,$3)',
    [user,id(campaignId,'Campagna'),id(inviteeId,'Destinatario')]);
   if(!rows[0])throw new CampaignRejected('Invito non disponibile',404);
   return {invite:{
    id:rows[0].notification_id,campaignId:rows[0].result_campaign_id,
    campaignName:rows[0].campaign_name,inviteeId:rows[0].result_invitee_id,
    email:rows[0].invitee_email,displayName:rows[0].invitee_display_name,
    createdAt:rows[0].result_created_at,status:rows[0].result_status,
   }};
  },
  async list(actorId){
   const user=identity(actorId);
   const {rows}=await run(
    'SELECT * FROM hollowgate_vtt.list_campaign_targeted_invites($1)',[user]);
   return {invites:rows.map(row=>({
    id:row.notification_id,campaignId:row.campaign_id,campaignName:row.campaign_name,
    ownerId:row.owner_id,ownerDisplayName:row.owner_display_name,
    status:row.status,createdAt:row.created_at,read:row.read,
   }))};
  },
  async respond(actorId,notificationId,action){
   const user=identity(actorId);
   if(!['accept','decline'].includes(action))throw new CampaignRejected('Risposta non valida',400);
   const {rows}=await run(
    'SELECT * FROM hollowgate_vtt.respond_campaign_targeted_invite($1,$2,$3)',
    [user,id(notificationId,'Invito'),action]);
   if(!rows[0])throw new CampaignRejected('Invito non disponibile',404);
   return {invite:{id:rows[0].notification_id,campaignId:rows[0].result_campaign_id,
    campaignName:rows[0].campaign_name,status:rows[0].result_status}};
  },
  async markRead(actorId,notificationId){
   const {rows}=await run('SELECT hollowgate_vtt.mark_campaign_invite_read($1,$2) AS changed',
    [identity(actorId),id(notificationId,'Notifica')]);
   if(!rows[0]?.changed)throw new CampaignRejected('Notifica non disponibile',404);
   return {read:true};
  },
  async leave(actorId,campaignId){
   const {rows}=await run('SELECT hollowgate_vtt.leave_joined_campaign($1,$2) AS changed',
    [identity(actorId),id(campaignId,'Campagna')]);
   if(!rows[0]?.changed)throw new CampaignRejected('Iscrizione non disponibile',404);
   return {leftCampaignId:campaignId};
  },
  async removePlayer(actorId,campaignId,playerId){
   const owner=identity(actorId),campaign=id(campaignId,'Campagna'),player=id(playerId,'Giocatore');
   if(player===owner)throw new CampaignRejected('Giocatore non valido',400);
   const owned=await run('SELECT 1 FROM hollowgate_vtt.campaigns WHERE id=$1 AND owner_id=$2',[campaign,owner]);
   if(owned.rowCount!==1)throw new CampaignRejected('Campagna non autorizzata',403);
   // Reuse the member-leave routine to detach personal sheets, revoke
   // assignments/claims and revoke the player's campaign membership atomically.
   const {rows}=await run('SELECT hollowgate_vtt.leave_joined_campaign($1,$2) AS changed',[player,campaign]);
   if(!rows[0]?.changed)throw new CampaignRejected('Giocatore non disponibile',404);
   return {removedPlayerId:player,campaignId:campaign};
  },
 };
}
