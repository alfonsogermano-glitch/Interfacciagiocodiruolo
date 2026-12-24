import {CatalogRejected,catalogId,catalogRevision} from './unassigned-catalog-contract.mjs';
export function createPersonalCampaignAttachmentService({pool}){
 async function list(actor,campaign){
  catalogId(actor);catalogId(campaign);
  const {rows}=await pool.query('SELECT x AS document FROM hollowgate_vtt.list_personal_campaign_sheets($1,$2) x',[actor,campaign]);
  return rows.map(({document:d})=>{
   if(!d||d.campaignId!==campaign||d.status!=='active'||!d.sheetData||typeof d.canEditPersonal!=='boolean')
    throw Error('Invalid personal campaign projection');
   catalogId(d.id);catalogId(d.ownerId);catalogId(d.personalOwnerId);catalogRevision(d.personalRevision);
   return d;
  });
 }
 return {
  list,
  async read(actor,campaign,id){
   catalogId(id);
   const character=(await list(actor,campaign)).find(row=>row.id===id&&row.canEditPersonal);
   if(!character)throw new CatalogRejected('Scheda personale non autorizzata',404);
   return {character};
  },
  async save(actor,campaign,id,body){
   catalogId(actor);catalogId(campaign);catalogId(id);
   if(!body||Array.isArray(body)||Object.keys(body).sort().join(',')!=='name,revision,sheetData'||
    typeof body.name!=='string'||!body.name.trim()||body.name.length>500||
    !body.sheetData||Array.isArray(body.sheetData)||typeof body.sheetData!=='object'||
    JSON.stringify(body.sheetData).length>100000)throw new CatalogRejected('Scheda personale non valida',400);
   catalogRevision(body.revision);
   let result;
   try{result=await pool.query('SELECT hollowgate_vtt.save_personal_campaign_sheet($1,$2,$3,$4,$5,$6::jsonb) AS character',
    [actor,campaign,id,body.revision,body.name,JSON.stringify(body.sheetData)]);}
   catch(error){
    if(['40001','40P01'].includes(error.code))throw new CatalogRejected('Scheda cambiata: ricarica prima di salvare.',409);
    if(error.code==='22023')throw new CatalogRejected(error.message==='ORIGINI_LOCKED'?'Le origini sono bloccate durante la campagna.':'Scheda non valida',400);
    throw error;
   }
   const character=result.rows[0]?.character;
   if(!character)throw new CatalogRejected('Scheda personale non autorizzata',404);
   return {character};
  },
  async media(actor,campaign,id,role='portrait'){
   catalogId(actor);catalogId(campaign);catalogId(id);
   if(!['portrait','cover'].includes(role))throw new CatalogRejected('Immagine non disponibile',404);
   const {rows}=await pool.query('SELECT * FROM hollowgate_vtt.read_personal_campaign_media($1,$2,$3,$4)',[actor,campaign,id,role]);
   const row=rows[0];if(!row)throw new CatalogRejected('Immagine non disponibile',404);
   const bytes=Buffer.from(row.bytes);
   if(!['image/jpeg','image/png','image/webp'].includes(row.mime_type)||bytes.length>2097152)throw Error('Corrupt personal media');
   return {characterId:id,mimeType:row.mime_type,dataBase64:bytes.toString('base64')};
  },
 };
}
function merge(old,added){
 const ids=new Set(old.map(row=>row.id));
 if(added.some(row=>ids.has(row.id)))throw Error('Ambiguous personal/campaign character identity');
 return [...old,...added];
}
/** Optional SQL gate; no behavior change before migration 051. */
export async function configurePersonalCampaignAttachments({pool,characters,playerCharacters,characterAssignments,characterPortraits}){
 const signatures=['list_personal_campaign_sheets(uuid,uuid)',
  'save_personal_campaign_sheet(uuid,uuid,uuid,integer,text,jsonb)',
  'read_personal_campaign_media(uuid,uuid,uuid,text)'].map(name=>'hollowgate_vtt.'+name);
 const {rows}=await pool.query(`SELECT coalesce(bool_and(to_regprocedure(signature) IS NOT NULL
  AND has_function_privilege(current_user,to_regprocedure(signature),'EXECUTE')),false) AS ready,
  to_regprocedure('hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)') IS NOT NULL
  AND has_function_privilege(current_user,
   to_regprocedure('hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)'),'EXECUTE')
   AS assigned_sheets_ready
  FROM unnest($1::text[]) required(signature)`,[signatures]);
 if(rows[0]?.ready!==true)return null;
 if(rows[0]?.assigned_sheets_ready!==true)
  throw Error('Player sheets require migration 052 assigned-only filter');
 if(!characters||!playerCharacters||!characterAssignments||!characterPortraits)
  throw Error('Personal attachments require character, player, assignment and portrait services');
 const personal=createPersonalCampaignAttachmentService({pool});
 const gmList=characters.list;
 characters.list=async(actor,campaign)=>{
  const [base,added]=await Promise.all([gmList(actor,campaign),personal.list(actor,campaign)]);
  return {characters:merge(base.characters,added.filter(row=>row.ownerId===actor))};
 };
 const assignments=characterAssignments.list;
 characterAssignments.list=async(actor,campaign)=>{
  const [base,added]=await Promise.all([assignments(actor,campaign),personal.list(actor,campaign)]);
  return {assignments:[...base.assignments,...added.filter(row=>row.ownerId===actor)
   .map(row=>({characterId:row.id,playerId:row.personalOwnerId}))]};
 };
 const memberList=playerCharacters.listMemberSheets;
 playerCharacters.listMemberSheets=async(actor,campaign)=>{
  const [base,added]=await Promise.all([memberList(actor,campaign),personal.list(actor,campaign)]);
  return {...base,characters:merge(base.characters,added)};
 };
 const assignedList=playerCharacters.list;
 playerCharacters.list=async(actor,campaign)=>{
  const [base,added]=await Promise.all([assignedList(actor,campaign),personal.list(actor,campaign)]);
  return {...base,characters:merge(base.characters,added.filter(row=>row.canEditPersonal))};
 };
 const portraitRead=characterPortraits.read;
 characterPortraits.read=async(actor,campaign,id)=>{
  try{return await personal.media(actor,campaign,id);}
  catch(error){if(error.status!==404)throw error;return portraitRead(actor,campaign,id);}
 };
 return personal;
}
