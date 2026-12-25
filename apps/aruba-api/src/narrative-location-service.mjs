import {NarrativeContentRejected} from './narrative-content-contract.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createNarrativeLocationService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 const id=(value,label)=>{
  if(typeof value!=='string'||!UUID.test(value))throw new NarrativeContentRejected(label+' non valido');
  return value;
 };
 async function list(ownerId,campaignId){
  id(ownerId,'Utente');id(campaignId,'Campagna');
  const allowed=await pool.query('SELECT hollowgate_vtt.narrative_content_owner_authorized($1,$2) AS allowed',
   [ownerId,campaignId]);
  if(allowed.rows[0]?.allowed!==true)throw new NarrativeContentRejected('Campagna non autorizzata',404);
  const result=await pool.query(
   'SELECT id,campaign_id,kind,payload FROM hollowgate_vtt.list_owned_locations($1,$2)',
   [ownerId,campaignId]);
  if(result.rows.length>1000)throw new Error('Invalid location listing');
  return {locations:result.rows.map(row=>({
   ...row.payload,id:row.id,campaignId:row.campaign_id,kind:row.kind,
  }))};
 }
 return {list};
}
