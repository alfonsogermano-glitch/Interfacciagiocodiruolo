import {VisualAssetRejected,validateVisualAssetDraft} from './visual-asset-contract.mjs';
const UUID=/^[0-9a-f-]{36}$/i;const data=(mime,bytes)=>`data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
const item=row=>({id:row.id,campaignId:row.campaign_id,name:row.name,type:row.asset_type,imageDataUrl:'',thumbnailDataUrl:data(row.thumbnail_mime,row.thumbnail_data),createdAt:new Date(row.created_at).toISOString()});
export function createVisualAssetService({pool}){if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');async function owner(ownerId,campaignId){if(!UUID.test(ownerId??'')||!UUID.test(campaignId??''))throw new VisualAssetRejected('Identità non valida');const result=await pool.query('SELECT hollowgate_vtt.visual_asset_owner_authorized($1,$2) AS allowed',[ownerId,campaignId]);if(result.rows[0]?.allowed!==true)throw new VisualAssetRejected('Campagna non autorizzata',404);}
  async function list(ownerId,campaignId){await owner(ownerId,campaignId);const result=await pool.query('SELECT * FROM hollowgate_vtt.list_owned_visual_assets($1,$2)',[ownerId,campaignId]);return {items:result.rows.map(item)};}
  async function listForPlayer(playerId,campaignId){if(!UUID.test(playerId??'')||!UUID.test(campaignId??''))throw new VisualAssetRejected('Identità non valida');const result=await pool.query('SELECT * FROM hollowgate_vtt.list_assigned_player_visual_assets($1,$2)',[playerId,campaignId]);return {items:result.rows.map(item)};}
  async function save(ownerId,campaignId,draft){const value=validateVisualAssetDraft(campaignId,draft);await owner(ownerId,campaignId);const result=await pool.query('SELECT hollowgate_vtt.save_owned_visual_asset($1,$2,$3,$4,$5,$6,$7,$8,$9) AS id',[ownerId,campaignId,value.id,value.name,value.type,value.source.mime,value.source.bytes,value.thumbnail.mime,value.thumbnail.bytes]);if(result.rows[0]?.id!==value.id)throw new Error('Visual asset write failed');return {item:{id:value.id,campaignId,name:value.name,type:value.type,imageDataUrl:'',thumbnailDataUrl:data(value.thumbnail.mime,value.thumbnail.bytes)}};}
  async function read(userId,campaignId,id){if(!UUID.test(id??''))throw new VisualAssetRejected('Asset non valido');const result=await pool.query('SELECT mime_type,source_data FROM hollowgate_vtt.read_authorized_visual_asset($1,$2,$3)',[userId,campaignId,id]);const row=result.rows[0];if(!row)throw new VisualAssetRejected('Asset non trovato',404);return {mimeType:row.mime_type,bytes:row.source_data};}
  async function collection(ownerId,campaignId){
   await owner(ownerId,campaignId);
   // One materialized usage scan for the whole collection; the confirmation
   // token is canonical (sorted, distinct) and matches the deletion check.
   const result=await pool.query(`WITH usage AS MATERIALIZED(
     SELECT * FROM hollowgate_vtt.visual_asset_collection_usage_all($1,$2))
    SELECT a.*,coalesce(u.usage,ARRAY[]::text[]) AS usage,
     md5(array_to_json(ARRAY(SELECT DISTINCT unnest(coalesce(u.usage,ARRAY[]::text[])) ORDER BY 1))::text) AS confirmation
    FROM hollowgate_vtt.list_owned_visual_assets($1,$2) a
    LEFT JOIN usage u ON u.asset_id=a.id`,[ownerId,campaignId]);
   return {items:result.rows.map(row=>({...item(row),usage:row.usage,confirmation:row.confirmation}))};
  }
  async function removeFromCollection(ownerId,campaignId,id,body){
   if(!UUID.test(id??'')||!body||Object.keys(body).join(',')!=='confirmation'||
    typeof body.confirmation!=='string'||!/^[a-f0-9]{32}$/.test(body.confirmation))
    throw new VisualAssetRejected('Conferma eliminazione non valida');
   await owner(ownerId,campaignId);
   let result;
   try{result=await pool.query('SELECT hollowgate_vtt.delete_collection_visual_asset($1,$2,$3,$4) AS id',
    [ownerId,campaignId,id,body.confirmation]);}
   catch(error){if(error.code==='40001')throw new VisualAssetRejected('Gli utilizzi sono cambiati. Riapri la raccolta e conferma di nuovo.',409);throw error;}
   if(result.rows[0]?.id!==id)throw new VisualAssetRejected('Immagine non trovata o non autorizzata',404);
   return {deleted:true};
  }
  async function remove(ownerId,campaignId,id){if(!UUID.test(id??''))throw new VisualAssetRejected('Asset non valido');await owner(ownerId,campaignId);const result=await pool.query('SELECT hollowgate_vtt.delete_owned_visual_asset($1,$2,$3) AS id',[ownerId,campaignId,id]);if(result.rows[0]?.id!==id)throw new VisualAssetRejected('Asset non trovato',404);return {deleted:true};}return {list,listForPlayer,save,read,remove,collection,removeFromCollection};}
