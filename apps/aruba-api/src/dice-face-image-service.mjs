import {createHash} from 'node:crypto';
import {CustomDieRejected} from './custom-die-contract.mjs';
import {readNoteRaster} from './note-image-raster.mjs';
import {diceFaceImageSource} from './dice-face-reference.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(value){
 if(typeof value!=='string'||!UUID.test(value))throw new CustomDieRejected('Identificativo faccia non valido.');
 return value;
}
export function validateDiceFaceImage(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='dataBase64,mimeType'||
  typeof body.dataBase64!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.dataBase64))
  throw new CustomDieRejected('Dati immagine faccia non validi.');
 if(body.dataBase64.length>174764)throw new CustomDieRejected('La faccia ottimizzata supera 128 KiB.',413);
 const bytes=Buffer.from(body.dataBase64,'base64');
 if(bytes.length<12||bytes.toString('base64')!==body.dataBase64)throw new CustomDieRejected('Codifica immagine faccia non valida.');
 if(bytes.length>131072)throw new CustomDieRejected('La faccia ottimizzata supera 128 KiB.',413);
 let info;
 try{info=readNoteRaster(bytes,body.mimeType);}catch{
  throw new CustomDieRejected('La faccia deve essere PNG, JPEG o WebP statica, senza metadati.');
 }
 if(info.width>512||info.height>512)throw new CustomDieRejected('La faccia ottimizzata supera 512 pixel per lato.',413);
 return {bytes,mimeType:body.mimeType,...info};
}
// Private storage service only. Not mounted in HTTP/UI until publication
// references for chat/Notes/history have their own authorization and retention.
export function createDiceFaceImageService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL pool required');
 return {
  async upload(actor,campaign,die,body){
   [actor,campaign,die].forEach(id);
   const image=validateDiceFaceImage(body);
   let rows;
   try{({rows}=await pool.query('SELECT * FROM hollowgate_vtt.upload_member_dice_face($1,$2,$3,$4,$5,$6,$7)',
    [actor,campaign,die,image.mimeType,image.width,image.height,image.bytes]));}
   catch(error){
    if(error.code==='P0001'&&error.message.includes('Custom dice face storage quota reached'))
     throw new CustomDieRejected('Quota immagini delle facce raggiunta.',409);
    throw error;
   }
   if(!rows[0])throw new CustomDieRejected('Dado non disponibile o non autorizzato.',404);
   if(!UUID.test(rows[0].image_id)||!UUID.test(rows[0].lease_id))throw Error('Invalid dice image upload acknowledgement');
   return {imageId:rows[0].image_id,leaseId:rows[0].lease_id,assetPath:rows[0].image_id,
    publicUrl:diceFaceImageSource(campaign,rows[0].image_id),width:image.width,height:image.height,byteLength:image.bytes.length};
  },
  async read(actor,campaign,image){
   [actor,campaign,image].forEach(id);
   const {rows}=await pool.query('SELECT * FROM hollowgate_vtt.read_member_dice_face($1,$2,$3)',[actor,campaign,image]);
   if(!rows[0])throw new CustomDieRejected('Immagine faccia non disponibile o non autorizzata.',404);
   const {mime_type:mimeType,bytes,digest}=rows[0];
   if(!['image/png','image/jpeg','image/webp'].includes(mimeType)||!Buffer.isBuffer(bytes)||bytes.length<12||
    bytes.length>131072||!Buffer.isBuffer(digest)||!createHash('sha256').update(bytes).digest().equals(digest))
    throw Error('Invalid stored dice image');
   return {mimeType,bytes,etag:`"dice-face-${image}-${digest.toString('hex')}"`};
  },
  async cancel(actor,campaign,die,image,body){
   [actor,campaign,die,image].forEach(id);
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).join(',')!=='leaseId')
    throw new CustomDieRejected('Lease immagine faccia non valida.');
   id(body.leaseId);
   const {rows}=await pool.query('SELECT hollowgate_vtt.cancel_member_dice_face($1,$2,$3,$4,$5) AS released',
    [actor,campaign,die,image,body.leaseId]);
   if(rows[0]?.released!==true)throw new CustomDieRejected('Caricamento non disponibile o non autorizzato.',404);
   return {released:true};
  },
  async collectExpired(){
   const {rows}=await pool.query('SELECT hollowgate_vtt.collect_expired_dice_faces() AS collected');
   if(!Number.isInteger(rows[0]?.collected)||rows[0].collected<0||rows[0].collected>10)throw Error('Invalid dice image maintenance result');
   return {collected:rows[0].collected};
  },
 };
}
