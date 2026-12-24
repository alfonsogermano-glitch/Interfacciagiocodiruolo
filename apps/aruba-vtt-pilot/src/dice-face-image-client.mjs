import {readNoteRaster} from '../../aruba-api/src/note-image-raster.mjs';
import {diceFaceImageSource} from '../../aruba-api/src/dice-face-reference.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function prepareDiceFaceImage(file){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))
  throw Error('Scegli una faccia PNG, JPEG o WebP statica. GIF e SVG non sono supportati.');
 if(file.size<1||file.size>8*1024*1024)throw Error('La sorgente della faccia non può superare 8 MiB.');
 const info=readNoteRaster(new Uint8Array(await file.arrayBuffer()),file.type,{allowMetadata:true});
 if(info.width*info.height>32000000||Math.max(info.width,info.height)>16000)throw Error('Immagine della faccia troppo grande.');
 const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
 const canvas=document.createElement('canvas');
 try{
  if(bitmap.width<1||bitmap.height<1||bitmap.width*bitmap.height>32000000)throw Error('Immagine della faccia troppo grande.');
  let side=512,quality=.84;
  for(let attempt=0;attempt<12;attempt++){
   canvas.width=side;canvas.height=side;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Ottimizzazione faccia non disponibile.');
   ctx.clearRect(0,0,side,side);
   const scale=Math.min(side/bitmap.width,side/bitmap.height);
   const width=bitmap.width*scale,height=bitmap.height*scale;
   ctx.drawImage(bitmap,(side-width)/2,(side-height)/2,width,height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
   if(!blob)throw Error('Ottimizzazione faccia non riuscita.');
   if(blob.size<=96*1024){
    const output=readNoteRaster(new Uint8Array(await blob.arrayBuffer()),blob.type);
     if(output.width!==side||output.height!==side)throw Error('Dimensioni faccia ottimizzata non valide.');
    return {blob,width:output.width,height:output.height};
   }
   if(quality>.45)quality-=.1;
   else side=Math.max(64,Math.round(side*.75));
  }
  throw Error('Impossibile ridurre la faccia entro i limiti di spazio.');
 }finally{bitmap.close();canvas.width=0;canvas.height=0;}
}
// The returned per-upload release function is important: a canonical image
// path is NOT a lease and cannot identify concurrent uploads safely.
export async function uploadPreparedDiceFace(fetchImpl,campaign,die,image){
 if(!UUID.test(campaign??'')||!UUID.test(die??''))throw Error('Ambito faccia non valido.');
 if(!(image?.blob instanceof Blob)||image.blob.size<12||image.blob.size>131072)
  throw Error('Faccia ottimizzata non valida.');
 const bytes=new Uint8Array(await image.blob.arrayBuffer());
 const actual=readNoteRaster(bytes,image.blob.type);
 if(actual.width>512||actual.height>512||image.width!==actual.width||image.height!==actual.height)
  throw Error('Dimensioni faccia non valide.');
 let binary='';
 for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
 const base=`/vtt/campaigns/${campaign}/custom-dice/${die}/face-images`;
 const result=await json(await fetchImpl(base,{
  method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{accept:'application/json','content-type':'application/json'},
  body:JSON.stringify({mimeType:image.blob.type,dataBase64:btoa(binary)}),
 }));
  if(!UUID.test(result?.imageId??'')||!UUID.test(result.leaseId??'')||
  result.assetPath!==result.imageId||
  result.publicUrl!==diceFaceImageSource(campaign,result.imageId)||result.width!==image.width||
  result.height!==image.height||result.byteLength!==image.blob.size)
  throw Error('Caricamento faccia non confermato.');
 return {assetPath:result.assetPath,publicUrl:result.publicUrl,leaseId:result.leaseId,
   release:async()=>{
   const ack=await json(await fetchImpl(base+'/'+result.imageId,{
    method:'DELETE',credentials:'same-origin',cache:'no-store',redirect:'error',
    headers:{accept:'application/json','content-type':'application/json'},
    body:JSON.stringify({leaseId:result.leaseId}),
   }));
   if(ack?.released!==true)throw Error('Rilascio faccia non confermato.');
  }};
}
async function json(response){
 let result;try{result=await response.json();}catch{throw Error('Risposta immagini facce non valida.');}
 if(!response.ok)throw Error(typeof result?.error==='string'?result.error:'Operazione immagine faccia non riuscita.');
 return result;
}
