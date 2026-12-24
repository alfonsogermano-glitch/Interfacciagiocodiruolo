// Native core only; HTTP access is behind the disabled-by-default core gate.
// Full image/UI restoration requires a separate asset lifecycle and acceptance.
import {randomUUID} from 'node:crypto';
import {CustomDieRejected,validateCustomDieDefinition,validateCustomDiePatch} from './custom-die-contract.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=value=>{
 if(typeof value!=='string'||!UUID.test(value))throw new CustomDieRejected('Identificativo dado/campagna non valido.');
 return value;
};
function mapRow(row){
 // Metadata wins over the stored definition. Identity never comes from JSON.
 return {...validateCustomDieDefinition(row.definition,{faceImagesEnabled:true,campaignId:row.campaign_id}),id:row.id,campaignId:row.campaign_id,
  ownerProfileId:row.owner_id,folderId:row.folder_id??null,sortOrder:row.sort_order,
  createdAt:new Date(row.created_at).toISOString(),updatedAt:new Date(row.updated_at).toISOString()};
}
export function createCustomDieService({pool,faceImagesEnabled=false}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 async function save(actor,campaign,die,data,create,parent=null){
  [actor,campaign,die].forEach(id);
  let result;
  try{
   result=parent===null?
    await pool.query('SELECT * FROM hollowgate_vtt.save_member_custom_die($1,$2,$3,$4::jsonb,$5)',
     [actor,campaign,die,JSON.stringify(data),create]):
    await pool.query('SELECT * FROM hollowgate_vtt.create_member_custom_die_in_folder($1,$2,$3,$4::jsonb,$5)',
     [actor,campaign,die,JSON.stringify(data),parent]);
  }catch(error){
   if(error.code==='22023')throw new CustomDieRejected('Definizione dado non valida.');
   if(error.code==='23505')throw new CustomDieRejected('Identificativo dado già utilizzato.',409);
   if(error.code==='42501'&&error.message.includes('Dice library destination not authorized'))
    throw new CustomDieRejected('Cartella non disponibile o non autorizzata.',404);
   if(error.code==='42501'&&error.message.includes('Custom die face not authorized'))
    throw new CustomDieRejected('Immagine della faccia non disponibile o non autorizzata.',404);
   if(error.code==='P0001'&&error.message.includes('Custom dice metadata quota reached'))
    throw new CustomDieRejected('Quota libreria dadi Custom raggiunta.',409);
   throw error;
  }
  if(!result.rows[0])throw new CustomDieRejected('Dado non disponibile o non autorizzato.',404);
  return {die:mapRow(result.rows[0])};
 }
 return {
  async list(actor,campaign){
   [actor,campaign].forEach(id);
   const {rows}=await pool.query('SELECT * FROM hollowgate_vtt.list_member_custom_dice($1,$2)',[actor,campaign]);
   return {dice:rows.map(mapRow)};
  },
  async create(actor,campaign,body){
   if(!body||typeof body!=='object'||Array.isArray(body))throw new CustomDieRejected('Dado non valido.');
   const {id:requestedId,folderId=null,...definition}=body;
   if(requestedId!==undefined)id(requestedId);
   if(folderId!==null)id(folderId);
   return save(actor,campaign,requestedId??randomUUID(),validateCustomDieDefinition(definition,{faceImagesEnabled,campaignId:campaign}),true,folderId);
  },
  async update(actor,campaign,die,patch){
   return save(actor,campaign,die,validateCustomDiePatch(patch,{faceImagesEnabled,campaignId:campaign}),false);
  },
  async remove(actor,campaign,die){
   [actor,campaign,die].forEach(id);
   const {rows}=await pool.query('SELECT hollowgate_vtt.delete_member_custom_die($1,$2,$3) AS deleted',[actor,campaign,die]);
   if(rows[0]?.deleted!==true)throw new CustomDieRejected('Dado non disponibile o non autorizzato.',404);
   return {deleted:true};
  },
 };
}
