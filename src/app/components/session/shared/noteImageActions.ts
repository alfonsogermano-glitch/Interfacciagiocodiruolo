/** Re-fetch through the current authorization, never export a stale canvas
 * from the page or persist browser-local URLs in the Note document. */
export async function loadNoteImageBlob(src:string):Promise<Blob>{
 const url=new URL(src,window.location.origin);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)
  throw Error('Indirizzo immagine non supportato.');
 const response=await fetch(url.href,{credentials:url.origin===window.location.origin?'include':'omit',cache:'no-cache'});
 if(!response.ok)throw Error(response.status===401||response.status===403||response.status===404?
  'Immagine non disponibile o accesso non più autorizzato.':`Immagine non scaricata (${response.status}).`);
 const blob=await response.blob();
 if(!['image/png','image/jpeg','image/webp'].includes(blob.type)||blob.size>20*1024*1024)
  throw Error('Il file non è un’immagine raster supportata o supera 20 MiB.');
 return blob;
}

/** Decode any supported raster and re-encode losslessly as PNG. */
export async function noteImageBlobPNG(blob:Blob):Promise<Blob>{
 const bitmap=await createImageBitmap(blob);
 const canvas=document.createElement('canvas');
 try{
  if(bitmap.width*bitmap.height>32000000)throw Error('Immagine troppo grande.');
  canvas.width=bitmap.width;canvas.height=bitmap.height;
  const context=canvas.getContext('2d');
  if(!context)throw Error('Conversione PNG non disponibile.');
  context.drawImage(bitmap,0,0);
  return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>
   value?resolve(value):reject(Error('Conversione PNG non riuscita.')),'image/png'));
 }finally{bitmap.close();canvas.width=0;canvas.height=0;}
}

export async function noteImageClipboardPNG(src:string):Promise<Blob>{
 const blob=await loadNoteImageBlob(src);
 return noteImageBlobPNG(blob);
}

/* ---- Note-internal image clipboard -------------------------------------
 * "Copia immagine" copies a note image to paste inside another note, not to
 * an external graphic editor. The stored source is reused; canonical bytes
 * are shared and reference counting keeps the blob alive. We still mirror
 * PNG pixels to the system clipboard best-effort when supported, but note→
 * note paste does not depend on it. */
let noteImageClipboard:string|null=null;
export const NOTE_IMAGE_COPIED_EVENT='hollowgate-note-image-copied';
export function getNoteImageClipboard():string|null{return noteImageClipboard;}
export function setNoteImageClipboard(src:string|null){noteImageClipboard=src;}

export async function copyNoteImage(src:string):Promise<void>{
 noteImageClipboard=src;
 try{window.dispatchEvent(new CustomEvent(NOTE_IMAGE_COPIED_EVENT,{detail:{src}}));}catch{/* non-browser */}
 // Best-effort external mirror; never required for note→note paste.
 if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')return;
 try{await navigator.clipboard.write([new ClipboardItem({'image/png':noteImageClipboardPNG(src)})]);}catch{/* internal paste still works */}
}

/** Download a classic graphic file. Never emit `.webp`; convert WebP to a
 * real PNG. Keep original PNG/JPEG bytes with the correct classic extension. */
export async function downloadNoteImage(src:string):Promise<void>{
 const blob=await loadNoteImageBlob(src);
 let output=blob;let extension='png';
 if(blob.type==='image/jpeg')extension='jpg';
 else if(blob.type!=='image/png')output=await noteImageBlobPNG(blob);
 const url=URL.createObjectURL(output);
 const anchor=document.createElement('a');
 anchor.href=url;
 anchor.download='immagine-nota.'+extension;
 document.body.appendChild(anchor);
 try{anchor.click();}finally{
  anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
}
