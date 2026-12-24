import {createHash} from 'node:crypto';
import {CampaignRejected} from './campaign-service.mjs';
import {readNoteRaster} from './note-image-raster.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=value=>{if(typeof value!=='string'||!UUID.test(value))throw new CampaignRejected('Identificatore immagine non valido',400);return value;};
export function validateNoteImage(body){
 if(!body||Array.isArray(body)||Object.keys(body).sort().join(',')!=='dataBase64,mimeType'||
  typeof body.dataBase64!=='string'||body.dataBase64.length>699052||
  !/^[A-Za-z0-9+/]+={0,2}$/.test(body.dataBase64))
  throw new CampaignRejected('Dati immagine non validi',400);
 const bytes=Buffer.from(body.dataBase64,'base64');
 if(bytes.length<12||bytes.length>524288||bytes.toString('base64')!==body.dataBase64)
  throw new CampaignRejected('L’immagine ottimizzata non può superare 512 KiB',413);
 let info;
 try{info=readNoteRaster(bytes,body.mimeType);}catch{throw new CampaignRejected('Formato immagine non valido o contenente animazioni/metadati non ammessi',400);}
 if(info.width>1600||info.height>1600)throw new CampaignRejected('L’immagine ottimizzata non può superare 1600 pixel per lato',413);
 return {bytes,mimeType:body.mimeType,...info};
}
export function createNoteImageService({pool}){
  if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 async function read(actor,campaign,image,map=false){
  [actor,campaign,image].forEach(id);
  const {rows}=await pool.query(map?
   'SELECT * FROM hollowgate_vtt.read_member_map_note_image($1,$2,$3)':
   'SELECT * FROM hollowgate_vtt.read_member_note_image($1,$2,$3)',[actor,campaign,image]);
  if(!rows[0])throw new CampaignRejected('Immagine non disponibile o non autorizzata',404);
  const {mime_type:mimeType,bytes,digest}=rows[0];
  if(!['image/png','image/jpeg','image/webp'].includes(mimeType)||
   !Buffer.isBuffer(bytes)||bytes.length>524288||!Buffer.isBuffer(digest)||
   !createHash('sha256').update(bytes).digest().equals(digest))throw Error('Invalid stored Note image');
  return {mimeType,bytes,etag:'"'+(map?'map-note-':'note-')+image+'-'+digest.toString('hex')+'"'};
 }
 return {
  async collectExpired(){
   await pool.query('SELECT hollowgate_vtt.collect_expired_note_images()');
  },
  async upload(actor,campaign,note,body){
   [actor,campaign,note].forEach(id);
   const image=validateNoteImage(body);
   let rows;
   try{({rows}=await pool.query(
    'SELECT * FROM hollowgate_vtt.upload_member_note_image($1,$2,$3,$4,$5,$6,$7)',
    [actor,campaign,note,image.mimeType,image.width,image.height,image.bytes]));}
   catch(error){if(error.code==='P0001'&&error.message.includes('quota reached'))
    throw new CampaignRejected('Quota immagini delle Note raggiunta. Libera spazio prima di caricarne altre.',409);
    throw error;}
   if(!rows[0]?.image_id)throw new CampaignRejected('Nota non disponibile o non autorizzata',404);
   return {imageId:rows[0].image_id,leaseId:rows[0].lease_id??null,src:`/vtt/campaigns/${campaign}/note-images/${rows[0].image_id}/content`,
    width:image.width,height:image.height,byteLength:image.bytes.length};
  },
   read:(actor,campaign,image)=>read(actor,campaign,image),
   readMap:(actor,campaign,image)=>read(actor,campaign,image,true),
  async cancel(actor,campaign,note,image,lease){
   [actor,campaign,note,image,lease].forEach(id);
   const {rows}=await pool.query('SELECT hollowgate_vtt.cancel_member_note_image($1,$2,$3,$4,$5) AS removed',[actor,campaign,note,image,lease]);
   if(rows[0]?.removed!==true)throw new CampaignRejected('Nota non disponibile o non autorizzata',404);
   return {released:true};
  },
 };
}
