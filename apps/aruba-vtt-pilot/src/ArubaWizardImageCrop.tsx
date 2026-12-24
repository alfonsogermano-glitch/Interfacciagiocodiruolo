import {useEffect,useRef,useState} from 'react';
import {ImageCropUploadModal as OriginalModal} from '../../../src/app/components/shared/ImageCropUploadModal';
import type {ImageCropCoreProps} from '../../../src/app/components/shared/ImageCropCore';
import {stageWizardImage} from './wizard-image-drafts.mjs';
async function dataUrl(blob:Blob){
 if(!['image/jpeg','image/png','image/webp'].includes(blob.type)||blob.size>2097152)
  throw Error('Immagine non valida o troppo grande (massimo 2 MB).');
 const bytes=new Uint8Array(await blob.arrayBuffer());let text='';
 for(let offset=0;offset<bytes.length;offset+=8192)text+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
 return `data:${blob.type};base64,${btoa(text)}`;
}
/** Original wizard modal/cropper, but no network or storage before PG save. */
export function ImageCropUploadModal(props:ImageCropCoreProps&{onClose:()=>void}){
 const source=useRef<string|null>(null);
 const [ready,setReady]=useState(false),[error,setError]=useState<string|null>(null);
 useEffect(()=>{
  let active=true;
  void fetch('/vtt/bootstrap',{credentials:'same-origin',cache:'no-store',redirect:'error'})
   .then(async response=>{
    if(!response.ok)throw Error('Sessione non verificata: conserva la bozza e riprova.');
    const body=await response.json();
    if(body.capabilities?.personalCharacterWizardMedia?.write!==true)
     throw Error('Salvataggio immagini nel wizard non abilitato sul server. Nessuna immagine è stata caricata.');
    if(active)setReady(true);
   }).catch(reason=>{if(active)setError(reason.message);});
  return()=>{active=false;};
 },[]);
 if(!ready)return <div role="dialog" aria-modal="true" aria-label="Immagine della bozza" className="aruba-image-pending">
  <section><p role={error?'alert':'status'}>{error??'Verifica del salvataggio immagini…'}</p>
   <button type="button" onClick={props.onClose}>Torna alla bozza</button></section>
 </div>;
 return <OriginalModal {...props} preserveSource
  uploadSource={async blob=>{source.current=await dataUrl(blob);return {publicUrl:source.current};}}
  uploadCropped={async blob=>({publicUrl:stageWizardImage(await dataUrl(blob),source.current)})}
  onUploaded={(url,extra)=>props.onUploaded(url,extra)}/>;
}
