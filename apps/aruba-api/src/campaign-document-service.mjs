import {CampaignDocumentRejected,validateCampaignDocumentIdentity,validateCampaignDocumentValue} from './campaign-document-contract.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createCampaignDocumentService({pool}){if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');async function owner(ownerId,campaignId){if(!UUID.test(ownerId??''))throw new CampaignDocumentRejected('Utente non valido');validateCampaignDocumentIdentity(campaignId,'map');const result=await pool.query('SELECT hollowgate_vtt.campaign_document_owner_authorized($1,$2) AS allowed',[ownerId,campaignId]);if(result.rows[0]?.allowed!==true)throw new CampaignDocumentRejected('Campagna non autorizzata',404);}
 async function read(ownerId,campaignId,key){key=validateCampaignDocumentIdentity(campaignId,key);await owner(ownerId,campaignId);const result=await pool.query('SELECT payload FROM hollowgate_vtt.read_owned_campaign_document($1,$2,$3)',[ownerId,campaignId,key]);return {value:result.rows[0]?.payload??null};}
 async function save(ownerId,campaignId,key,value){
  key=validateCampaignDocumentIdentity(campaignId,key);
  value=validateCampaignDocumentValue(campaignId,key,value);await owner(ownerId,campaignId);
  let result;
  try{result=await pool.query('SELECT hollowgate_vtt.save_owned_campaign_document($1,$2,$3,$4::jsonb) AS saved',[ownerId,campaignId,key,JSON.stringify(value)]);}
  catch(error){
   if(error.code==='42501'&&error.message.includes('Map Note image not authorized'))
    throw new CampaignDocumentRejected('Immagine della mappa non disponibile o non autorizzata',403);
   if(error.code==='P0001'&&error.message.includes('Note image storage quota reached'))
    throw new CampaignDocumentRejected('Quota immagini raggiunta: impossibile salvare altri riferimenti sulla mappa.',409);
   throw error;
  }
  if(result.rows[0]?.saved!==true)throw new Error('Campaign document write failed');
  return {value};
 }
 async function remove(ownerId,campaignId,key){key=validateCampaignDocumentIdentity(campaignId,key);await owner(ownerId,campaignId);await pool.query('SELECT hollowgate_vtt.delete_owned_campaign_document($1,$2,$3)',[ownerId,campaignId,key]);return {deleted:true};}
 return {read,save,remove};}
