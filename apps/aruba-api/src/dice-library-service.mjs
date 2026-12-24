import {randomUUID} from 'node:crypto';
import {CustomDieRejected} from './custom-die-contract.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(value){
 if(typeof value!=='string'||!UUID.test(value))throw new CustomDieRejected('Identificativo libreria dadi non valido.');
 return value;
}
function fields(body,allowed){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!allowed.includes(k)))
  throw new CustomDieRejected('Campi libreria dadi non validi.');
}
function name(value){
 if(typeof value!=='string'||!value.trim()||value.length>200||/[\u0000-\u001f]/u.test(value))
  throw new CustomDieRejected('Nome cartella non valido.');
 return value.trim();
}
function icon(value){
 if(value===null)return null;
 if(typeof value!=='string'||!/^[a-zA-Z0-9:_-]{1,100}$/.test(value))
  throw new CustomDieRejected('Icona cartella non valida.');
 return value;
}
function mapRow(row){
 return {id:row.id,campaignId:row.campaign_id,ownerProfileId:row.owner_id,name:row.name,
  iconName:row.icon_name,parentFolderId:row.parent_folder_id,sortOrder:row.sort_order,
  createdAt:new Date(row.created_at).toISOString(),updatedAt:new Date(row.updated_at).toISOString()};
}
export function createDiceLibraryService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 async function query(sql,args){
  try{return await pool.query(sql,args);}
  catch(error){
   if(error.code==='22023')throw new CustomDieRejected('Spostamento o cartella non validi: controlla struttura e limite di cinque livelli.');
   if(error.code==='P0001'&&error.message.includes('Custom dice metadata quota reached'))
    throw new CustomDieRejected('Quota libreria dadi Custom raggiunta.',409);
   throw error;
  }
 }
 async function save(actor,campaign,folder,create,folderName,folderIcon,iconSet,parent){
  [actor,campaign,folder].forEach(id);
  const {rows}=await query('SELECT * FROM hollowgate_vtt.save_member_dice_folder($1,$2,$3,$4,$5,$6,$7,$8)',
   [actor,campaign,folder,create,folderName,folderIcon,iconSet,parent]);
  if(!rows[0])throw new CustomDieRejected('Cartella non disponibile o non autorizzata.',404);
  return {folder:mapRow(rows[0])};
 }
 return {
  async list(actor,campaign){
   [actor,campaign].forEach(id);
   const {rows}=await query('SELECT * FROM hollowgate_vtt.list_member_dice_folders($1,$2)',[actor,campaign]);
   return {folders:rows.map(mapRow)};
  },
  async create(actor,campaign,body){
   fields(body,['name','iconName','parentFolderId']);
   const parent=body.parentFolderId===undefined||body.parentFolderId===null?null:id(body.parentFolderId);
   return save(actor,campaign,randomUUID(),true,name(body.name),body.iconName===undefined?null:icon(body.iconName),true,parent);
  },
  async update(actor,campaign,folder,body){
   fields(body,['name','iconName']);
   if(!Object.keys(body).length)throw new CustomDieRejected('Modifica cartella vuota.');
   return save(actor,campaign,folder,false,body.name===undefined?null:name(body.name),
    body.iconName===undefined?null:icon(body.iconName),Object.hasOwn(body,'iconName'),null);
  },
  async move(actor,campaign,body){
   [actor,campaign].forEach(id);
   fields(body,['nodeType','nodeId','destinationFolderId','destinationIndex']);
   if(!['folder','formula','custom-die'].includes(body.nodeType)||
    !Number.isInteger(body.destinationIndex)||body.destinationIndex<0||body.destinationIndex>1000)
    throw new CustomDieRejected('Spostamento libreria non valido.');
   id(body.nodeId);
   const parent=body.destinationFolderId===null?null:id(body.destinationFolderId);
   const {rows}=await query('SELECT hollowgate_vtt.move_member_dice_library_node($1,$2,$3,$4,$5,$6) AS moved',
    [actor,campaign,body.nodeType,body.nodeId,parent,body.destinationIndex]);
   if(rows[0]?.moved!==true)throw new CustomDieRejected('Elemento o cartella non disponibile o non autorizzato.',404);
   return {moved:true};
  },
  async remove(actor,campaign,folder,body){
   [actor,campaign,folder].forEach(id);
   fields(body,['deleteContents']);
   if(typeof body.deleteContents!=='boolean')throw new CustomDieRejected('Conferma esplicita eliminazione contenuti richiesta.');
   const {rows}=await query('SELECT hollowgate_vtt.delete_member_dice_folder($1,$2,$3,$4) AS deleted',
    [actor,campaign,folder,body.deleteContents]);
   if(rows[0]?.deleted!==true)throw new CustomDieRejected('Cartella non disponibile o non autorizzata.',404);
   return {deleted:true};
  },
 };
}
