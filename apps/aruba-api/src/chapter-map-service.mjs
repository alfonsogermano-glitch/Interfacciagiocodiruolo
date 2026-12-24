import {createHash} from 'node:crypto';
import {readNoteRaster} from './note-image-raster.mjs';
import {ChapterRejected} from './chapter-contract.mjs';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BYTES=4194304;
const validateId=value=>{
 if(typeof value!=='string'||!UUID.test(value))throw new ChapterRejected('Mappa non valida');
};
export function validateChapterMap(body){
 if(!body||Array.isArray(body)||typeof body!=='object'||
  Object.keys(body).sort().join(',')!=='dataBase64,fileName,mimeType'||
  body.mimeType!=='image/webp'||typeof body.fileName!=='string'||
  !body.fileName.trim()||body.fileName.length>160||/[\x00-\x1f\x7f]/.test(body.fileName)||
  typeof body.dataBase64!=='string'||body.dataBase64.length>Math.ceil(MAX_BYTES/3)*4||
  !/^[A-Za-z0-9+/]+={0,2}$/.test(body.dataBase64))
  throw new ChapterRejected('Immagine mappa non valida');
 const bytes=Buffer.from(body.dataBase64,'base64');
 if(bytes.length<12||bytes.length>MAX_BYTES||bytes.toString('base64')!==body.dataBase64)
  throw new ChapterRejected('Mappa ottimizzata troppo grande',413);
 let size;
 try{size=readNoteRaster(bytes,'image/webp');}catch{
  throw new ChapterRejected('Mappa WebP statica non valida');
 }
 if(size.width>4096||size.height>4096)throw new ChapterRejected('Dimensioni mappa non valide',413);
 return {bytes,fileName:body.fileName.trim(),...size,
  digest:createHash('sha256').update(bytes).digest()};
}
export function createChapterMapService({pool}){
 if(typeof pool?.query!=='function')throw new TypeError('PostgreSQL required');
 return {
  async save(actor,campaign,chapter,body){
   [actor,campaign,chapter].forEach(validateId);
   const image=validateChapterMap(body);
   let result;
   try{result=await pool.query(
    'SELECT hollowgate_vtt.save_owned_chapter_map($1,$2,$3,$4,$5,$6,$7,$8) AS chapter',
    [actor,campaign,chapter,image.fileName,image.width,image.height,image.bytes,image.digest]);}
   catch(error){
    if(error.code==='P0001'&&error.message.includes('Chapter map quota reached'))
     throw new ChapterRejected('Quota mappe della campagna raggiunta',409);
    throw error;
   }
   if(!result.rows[0]?.chapter)throw new ChapterRejected('Capitolo non autorizzato',404);
   return {chapter:result.rows[0].chapter};
  },
  async read(actor,campaign,chapter){
   [actor,campaign,chapter].forEach(validateId);
   const result=await pool.query(
    'SELECT * FROM hollowgate_vtt.read_member_chapter_map($1,$2,$3)',
    [actor,campaign,chapter]);
   const row=result.rows[0];
   if(!row)throw new ChapterRejected('Mappa non disponibile',404);
   if(row.mime_type!=='image/webp'||!Buffer.isBuffer(row.bytes)||
    row.bytes.length>MAX_BYTES||!Buffer.isBuffer(row.digest)||
    !createHash('sha256').update(row.bytes).digest().equals(row.digest))
    throw new Error('Invalid stored Chapter map');
   return {mimeType:'image/webp',bytes:row.bytes,
    etag:'"chapter-map-'+chapter+'-'+row.digest.toString('hex')+'"'};
  },
 };
}
