const RULESETS=new Set(['hsc','dnd5e','pathfinder','coc7e','cocclassic','custom']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class CampaignRejected extends Error {
 constructor(message,status=400){super(message);this.status=status;}
}
export function createCampaignService({pool,deletionEnabled=false}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 const userId=id=>{
  if(typeof id!=='string'||!UUID.test(id))
   throw new CampaignRejected('Utente non valido',401);
  return id;
 };
 const assetUrl=(campaignId,assetId)=>assetId
  ?`/vtt/campaigns/${campaignId}/visual-assets/${assetId}/content`:null;
 const row=c=>({
  id:c.id,name:c.name,description:c.description,ruleset:c.ruleset,ownerId:c.owner_id,
  createdAt:c.created_at,updatedAt:c.updated_at,lastOpenedAt:c.last_opened_at,
  logoUrl:assetUrl(c.id,c.logo_asset_id),coverImageUrl:assetUrl(c.id,c.cover_asset_id),
 });
 async function list(ownerId){
  const result=await pool.query('SELECT * FROM hollowgate_vtt.list_owned_campaigns($1)',[userId(ownerId)]);
  return {campaigns:result.rows.map(row)};
 }
 async function create(ownerId,body){
  if(!body||typeof body!=='object'||Array.isArray(body)||
   Object.keys(body).some(k=>!['name','description','ruleset'].includes(k))||
   typeof body.name!=='string'||body.name.trim().length<1||body.name.trim().length>100||
   typeof body.description!=='string'||body.description.length>4000||
   typeof body.ruleset!=='string'||!RULESETS.has(body.ruleset))
    throw new CampaignRejected('Dati campagna non validi');
  const id=userId(ownerId);
  const created=await pool.query('SELECT hollowgate_vtt.create_owned_campaign($1,$2,$3,$4) AS id',
    [id,body.name.trim(),body.description,body.ruleset]);
  if(!created.rows[0]?.id)throw new Error('Campaign insert failed');
  const listed=await list(ownerId);
  const campaign=listed.campaigns.find(c=>c.id===created.rows[0].id);
  if(!campaign)throw new Error('Campaign not visible to owner');
  return {campaign};
 }
 async function update(ownerId,campaignId,body){
  const id=userId(ownerId);
  if(typeof campaignId!=='string'||!UUID.test(campaignId))
   throw new CampaignRejected('Campagna non valida',400);
  if(!body||typeof body!=='object'||Array.isArray(body)||
    Object.keys(body).length!==2||
    Object.keys(body).some(k=>!['name','description'].includes(k))||
    typeof body.name!=='string'||body.name.trim().length<1||body.name.trim().length>100||
    typeof body.description!=='string'||body.description.length>4000)
    throw new CampaignRejected('Dati campagna non validi',400);
  const result=await pool.query('SELECT hollowgate_vtt.update_owned_campaign($1,$2,$3,$4) AS id',
    [id,campaignId,body.name.trim(),body.description]);
  if(!result.rows[0]?.id)throw new CampaignRejected('Campagna non trovata',404);
  const listed=await list(id);
  const campaign=listed.campaigns.find(c=>c.id===campaignId);
  if(!campaign)throw new CampaignRejected('Campagna non trovata',404);
  return {campaign};
 }
 async function setBranding(ownerId,campaignId,body){
  const id=userId(ownerId);
  if(typeof campaignId!=='string'||!UUID.test(campaignId))
   throw new CampaignRejected('Campagna non valida',400);
  if(!body||typeof body!=='object'||Array.isArray(body)||
    Object.keys(body).length!==2||
    Object.keys(body).some(k=>!['logoAssetId','coverAssetId'].includes(k))||
    [body.logoAssetId,body.coverAssetId].some(v=>v!==null&&(typeof v!=='string'||!UUID.test(v))))
   throw new CampaignRejected('Dati immagine campagna non validi',400);
  const result=await pool.query(
   'SELECT * FROM hollowgate_vtt.set_owned_campaign_branding($1,$2,$3,$4)',
   [id,campaignId,body.logoAssetId,body.coverAssetId]);
  if(!result.rows[0])throw new CampaignRejected('Campagna o asset non valido',404);
  const listed=await list(id);
  const campaign=listed.campaigns.find(c=>c.id===campaignId);
  if(!campaign)throw new CampaignRejected('Campagna non trovata',404);
  return {campaign};
 }
  async function remove(ownerId,campaignId,body){
   if(!deletionEnabled)throw new CampaignRejected('Cancellazione campagne non abilitata',503);
   const actor=userId(ownerId);
   if(typeof campaignId!=='string'||!UUID.test(campaignId))
    throw new CampaignRejected('Campagna non valida');
   if(!body||typeof body!=='object'||Array.isArray(body)||
    Object.keys(body).length!==1||typeof body.confirmationName!=='string'||
    body.confirmationName.length<1||body.confirmationName.length>100)
    throw new CampaignRejected('Conferma cancellazione non valida');
   // The database routine must lock the campaign, authorize its current
   // owner, compare the exact name and detach personal characters atomically.
   const result=await pool.query(
    'SELECT hollowgate_vtt.delete_owned_campaign($1,$2,$3) AS id',
    [actor,campaignId,body.confirmationName]);
   if(result.rows[0]?.id!==campaignId)
    throw new CampaignRejected('Campagna non autorizzata o nome non corrispondente',409);
   return {deletedCampaignId:campaignId};
  }
  async function brandingSource(ownerId,campaignId,kind,body){
   const actor=userId(ownerId);
   if(!UUID.test(campaignId??'')||!['logo','cover'].includes(kind))
    throw new CampaignRejected('Sorgente campagna non valida');
   if(body!==undefined){
    if(!body||Object.keys(body).sort().join(',')!=='cropArea,cropAssetId,sourceAssetId'||
     !UUID.test(body.sourceAssetId??'')||!UUID.test(body.cropAssetId??''))
     throw new CampaignRejected('Dati sorgente non validi');
    const saved=await pool.query(
     'SELECT hollowgate_vtt.save_owned_campaign_branding_source($1,$2,$3,$4,$5,$6::jsonb) AS saved',
     [actor,campaignId,kind,body.sourceAssetId,body.cropAssetId,JSON.stringify(body.cropArea)]);
    if(saved.rows[0]?.saved!==true)throw new CampaignRejected('Sorgente o ritaglio non autorizzato',404);
   }
   const result=await pool.query(
    'SELECT * FROM hollowgate_vtt.read_owned_campaign_branding_source($1,$2,$3)',[actor,campaignId,kind]);
   const source=result.rows[0];
   const crops=await pool.query('SELECT id FROM hollowgate_vtt.list_owned_branding_crop_ids($1,$2)',[actor,campaignId]);
   return {cropAssetIds:crops.rows.map(row=>row.id),
    source:source?{sourceAssetId:source.source_asset_id,cropAssetId:source.crop_asset_id,
    cropArea:source.crop_area,sourceUrl:assetUrl(campaignId,source.source_asset_id)}:null};
  }
   return {list,create,update,setBranding,brandingSource,...(deletionEnabled?{remove}:{})};
}
