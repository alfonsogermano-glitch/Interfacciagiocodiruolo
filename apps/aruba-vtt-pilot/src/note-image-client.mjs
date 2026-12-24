import {readNoteRaster} from '../../aruba-api/src/note-image-raster.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function prepareNoteImage(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))
  throw Error('Scegli un’immagine statica JPEG, PNG o WebP. GIF e SVG non sono inclusi.');
 if(file.size>20*1024*1024)throw Error('Il file delle Note non può superare 20 MiB. Le mappe grandi avranno una gestione separata.');
 const source=readNoteRaster(new Uint8Array(await file.arrayBuffer()),file.type,{allowMetadata:true});
 if(source.width*source.height>32000000||Math.max(source.width,source.height)>16000)
  throw Error('L’immagine sorgente è troppo grande per le Note.');
 const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
 const canvas=document.createElement('canvas');
 try{
  let scale=Math.min(1,1600/bitmap.width,1600/bitmap.height);
  let quality=.84;
  for(let attempt=0;attempt<10;attempt++){
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');
   if(!ctx)throw Error('Ottimizzazione immagine non disponibile nel browser.');
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
   if(!blob)throw Error('Ottimizzazione immagine non riuscita.');
   if(blob.size<=384*1024){
    readNoteRaster(new Uint8Array(await blob.arrayBuffer()),blob.type);
    return {blob,width:canvas.width,height:canvas.height,originalBytes:file.size};
   }
   if(quality>.55)quality-=.1;
   else scale*=.8;
  }
  throw Error('Non è stato possibile ridurre l’immagine senza superare i limiti delle Note.');
 }finally{bitmap.close();canvas.width=0;canvas.height=0;}
}
const encoded=blob=>new Promise((resolve,reject)=>{
 const reader=new FileReader();
 reader.onerror=()=>reject(Error('Lettura immagine ottimizzata non riuscita'));
 reader.onload=()=>resolve(String(reader.result).split(',')[1]);
 reader.readAsDataURL(blob);
});
const body=async response=>{
 let value;try{value=await response.json();}catch{throw Error('Risposta immagini non valida');}
 if(!response.ok)throw Error(value.error??'Operazione immagine non riuscita');
 return value;
};
export async function uploadNoteImage(fetcher,campaignId,noteId,image){
 if(!UUID.test(campaignId??'')||!UUID.test(noteId??''))throw Error('Nota immagine non valida');
 if(!(image.blob instanceof Blob)||image.blob.size>524288)throw Error('Immagine ottimizzata non valida');
 const base=`/vtt/campaigns/${campaignId}/notes/${noteId}/images`;
 const result=await body(await fetcher(base,{method:'POST',credentials:'include',
  headers:{'content-type':'application/json',accept:'application/json'},
  body:JSON.stringify({mimeType:image.blob.type,dataBase64:await encoded(image.blob)})}));
 if(!UUID.test(result.imageId??'')||
  (result.leaseId!==null&&!UUID.test(result.leaseId??''))||
  result.src!==`/vtt/campaigns/${campaignId}/note-images/${result.imageId}/content`||
  result.width!==image.width||result.height!==image.height||result.byteLength!==image.blob.size)
  throw Error('Caricamento immagine non confermato');
 return {src:result.src,release:async()=>{
  if(result.leaseId===null)return;
  await body(await fetcher(base+'/'+result.imageId,{method:'DELETE',credentials:'include',
   headers:{accept:'application/json','content-type':'application/json'},body:JSON.stringify({leaseId:result.leaseId})}));
 }};
}
