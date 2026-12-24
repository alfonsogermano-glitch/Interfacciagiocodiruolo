import {CampaignRejected} from './campaign-service.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const map=row=>({
 id:row.id,campaignId:row.campaign_id,ownerId:row.owner_id,
 name:row.name,sheetData:row.sheet_data,status:row.status,
 createdAt:row.created_at,updatedAt:row.updated_at,
});
const assetUrl=(campaignId,assetId)=>assetId
 ?`/vtt/campaigns/${campaignId}/visual-assets/${assetId}/content`:null;
export function createPlayerCharacterService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 return {
  async listCampaigns(playerId){
   if(typeof playerId!=='string'||!UUID.test(playerId))
    throw new CampaignRejected('Utente non valido',400);
   const {rows}=await pool.query(
    'SELECT * FROM hollowgate_vtt.list_joined_player_campaigns($1)',[playerId]);
   return {campaigns:rows.map(r=>({
    id:r.id,ownerId:r.owner_id,name:r.name,description:r.description,
    ruleset:r.ruleset,createdAt:r.created_at,
    logoUrl:assetUrl(r.id,r.logo_asset_id),
    coverImageUrl:assetUrl(r.id,r.cover_asset_id),
   }))};
  },
   async list(playerId,campaignId){
   if(typeof playerId!=='string'||!UUID.test(playerId)||
      typeof campaignId!=='string'||!UUID.test(campaignId))
    throw new CampaignRejected('Campagna non valida',400);
   // Only a DEFINER function checks the authenticated player and current
   // assignment. No browser-supplied ownerId, playerId, or table reads.
   const {rows}=await pool.query(
    'SELECT * FROM hollowgate_vtt.list_assigned_player_character_sheets($1,$2)',
    [playerId,campaignId]);
    return {characters:rows.map(map)};
   },
   async listMemberSheets(playerId,campaignId){
    if(!UUID.test(playerId??'')||!UUID.test(campaignId??''))
     throw new CampaignRejected('Campagna non valida',400);
    const [characters,npcs,monsters]=await Promise.all([
     // Unassigned campaign-native PGs remain claimable, but are not party sheets.
     pool.query('SELECT * FROM hollowgate_vtt.list_assigned_member_player_character_sheets($1,$2)',[playerId,campaignId]),
     pool.query('SELECT * FROM hollowgate_vtt.list_member_visible_narrative_sheets($1,$2,$3)',[playerId,campaignId,'npcs']),
     pool.query('SELECT * FROM hollowgate_vtt.list_member_visible_narrative_sheets($1,$2,$3)',[playerId,campaignId,'monsters']),
    ]);
    if(characters.rows.length>1000||npcs.rows.length>1000||monsters.rows.length>1000)
     throw new Error('Too many campaign sheets');
    return {characters:characters.rows.map(map),
     npcs:npcs.rows.map(row=>({id:row.id,campaignId:row.campaign_id,...row.payload})),
     monsters:monsters.rows.map(row=>({id:row.id,campaignId:row.campaign_id,...row.payload}))};
   },
   async readClaimed(playerId,campaignId,characterId){
    if(!UUID.test(playerId??'')||!UUID.test(campaignId??'')||!UUID.test(characterId??''))
     throw new CampaignRejected('Identificatore non valido',400);
    const {rows}=await pool.query(
     'SELECT * FROM hollowgate_vtt.read_claimed_player_character_sheet($1,$2,$3)',
     [playerId,campaignId,characterId]);
    if(!rows[0])throw new CampaignRejected('Scheda non disponibile',404);
    return {character:map(rows[0])};
   },
  };
}
