import {useEffect,useRef,useState} from 'react';
import {ImageCropCore} from '../../../src/app/components/shared/ImageCropCore';
import {EntityImageTab as UnavailableImageTab} from './ArubaEntityDependencies';
import {isPersonalCharacterMediaEnabled,isNativeCatalogMediaEnabled,nativeCatalogMediaUrl,uploadNativeCatalogMedia,removeNativeCatalogMedia} from './ArubaCatalogService';
type Props={
 entityId:string;entityName:string;bucket:string;canEdit:boolean;
 imageUrl?:string|null;sourceImageUrl?:string|null;
 onPortraitChange:(patch:{portraitImageUrl?:string;portraitSourceImageUrl?:string;portraitCropArea?:any})=>void;
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function request(path:string,body?:unknown){
 const result=await fetch(path,{method:body===undefined?'GET':'PUT',credentials:'same-origin',cache:'no-store',redirect:'error',
  ...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 if(result.status===404&&body===undefined)return null;
 if(!result.ok)throw Error(result.status===409?'Immagine modificata: ricarica prima di riprovare.':`Immagine non salvata (${result.status}).`);
 return result.json();
}
async function base64(blob:Blob){
 const bytes=new Uint8Array(await blob.arrayBuffer());
 let result='';
 for(let offset=0;offset<bytes.length;offset+=8192)result+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
 return btoa(result);
}
/** Personal transport only; never use the campaign portrait endpoint or Supabase. */
export function EntityImageTab(props:Props){
 if(isNativeCatalogMediaEnabled(props.entityId))
  return <NativeCatalogImageEditor key={props.entityId} {...props}/>;
 // EntityDetailView does not pass storage metadata to image tabs. A personal
 // image URL is therefore not sufficient authorization: the API verifies the
 // logical owner on every read/write. Non-character buckets remain explicit.
 if(!['character-portraits','character-images'].includes(props.bucket)||!isPersonalCharacterMediaEnabled(props.entityId))
  return <UnavailableImageTab/>;
 return <PersonalImageEditor key={props.entityId} {...props}/>;
}
function NativeCatalogImageEditor({entityId,entityName,canEdit,imageUrl,sourceImageUrl,onPortraitChange}:Props){
 const [portrait,setPortrait]=useState<string|undefined>(()=>nativeCatalogMediaUrl(entityId,'portrait')??imageUrl??undefined);
 const [source,setSource]=useState<string|undefined>(()=>nativeCatalogMediaUrl(entityId,'source')??sourceImageUrl??undefined);
 const [error,setError]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const pendingSource=useRef<Blob|null>(null);
 const alive=useRef(true);
 useEffect(()=>()=>{alive.current=false;},[]);
 async function guard(task:()=>Promise<void>){
  if(!canEdit)throw Error('Modifica immagine non autorizzata');
  if(busy)throw Error('Salvataggio immagine gi�� in corso');
  setBusy(true);setError(null);
  try{await task();}
  catch(reason){if(alive.current)setError(reason instanceof Error?reason.message:'Immagine non salvata');throw reason;}
  finally{if(alive.current)setBusy(false);}
 }
 const uploadSource=(blob:Blob)=>{
  pendingSource.current=blob;
  return base64(blob).then(b64=>({publicUrl:`data:${blob.type};base64,${b64}`}));
 };
 const uploadCropped=(blob:Blob)=>{
  let resultUrl='';
  return guard(async()=>{
   const original=pendingSource.current;
   if(original)await uploadNativeCatalogMedia(entityId,'source',original);
   const saved=await uploadNativeCatalogMedia(entityId,'portrait',blob);
   resultUrl=saved.dataUrl;pendingSource.current=null;
  }).then(()=>{
   if(!resultUrl)throw Error('Salvataggio immagine non confermato');
   return {publicUrl:resultUrl};
  });
 };
 return <section aria-label={'Immagine di '+entityName} className="space-y-4">
  {error&&<p role="alert" className="error">{error}</p>}
  {busy&&<p role="status">Salvataggio immagine�?�</p>}
  <fieldset disabled={!canEdit||busy} className={!canEdit||busy?'opacity-90':''}>
   <ImageCropCore bucket="aruba-native-catalog" storagePath={entityId+'.png'}
    uploadLabel={'Seleziona il ritratto di '+entityName}
    existingImageUrl={source??portrait} cropShape="rect" aspect={1} preserveSource
    uploadSource={uploadSource} uploadCropped={uploadCropped}
    onUploaded={(url,extra)=>{
     const sourceUrl=nativeCatalogMediaUrl(entityId,'source')??undefined;
     setPortrait(url);if(sourceUrl)setSource(sourceUrl);
     onPortraitChange({portraitImageUrl:url,...(sourceUrl?{portraitSourceImageUrl:sourceUrl}:{}),
      portraitCropArea:extra?.cropArea??null});
    }}
    onRemove={(portrait||source)?()=>{void guard(async()=>{
     await removeNativeCatalogMedia(entityId,'portrait');
     await removeNativeCatalogMedia(entityId,'source');
     setPortrait(undefined);setSource(undefined);
     onPortraitChange({portraitImageUrl:'',portraitSourceImageUrl:'',portraitCropArea:null});
    }).catch(()=>{});}:undefined}/>
  </fieldset>
 </section>;
}
function PersonalImageEditor({entityId,entityName,canEdit,onPortraitChange}:Props){
 const [loading,setLoading]=useState(true),[error,setError]=useState<string|null>(null);
 const [portrait,setPortrait]=useState<string>(),[source,setSource]=useState<string>();
 const revisions=useRef<Record<string,number>>({portrait:0,source:0});
 const pendingSource=useRef<Blob|null>(null);
 const alive=useRef(true);
 const root=`/vtt/catalog/logical-characters/${entityId}/media/`;
 useEffect(()=>{
  alive.current=true;
  if(!UUID.test(entityId)){setError('Personaggio non valido');setLoading(false);return;}
  void Promise.all(['portrait','source'].map(async role=>{
   const value=await request(root+role);
   if(!alive.current)return;
   revisions.current[role]=value?.revision??0;
   const url=value?`data:${value.mimeType};base64,${value.dataBase64}`:undefined;
   if(role==='portrait')setPortrait(url);else setSource(url);
  })).catch(reason=>{if(alive.current)setError(reason.message);})
   .finally(()=>{if(alive.current)setLoading(false);});
  return()=>{alive.current=false;};
 },[entityId,root]);
 async function upload(role:string,blob:Blob){
  if(!canEdit||!alive.current||loading||error)throw Error('Ricarica il ritratto prima di salvarlo.');
  if(role==='source'){
   pendingSource.current=blob;
   return {publicUrl:`data:${blob.type};base64,${await base64(blob)}`};
  }
  const original=pendingSource.current;
  const value=await request(root+'portrait-bundle',{
   portrait:{revision:revisions.current.portrait,mimeType:blob.type,dataBase64:await base64(blob)},
   source:original?{revision:revisions.current.source,mimeType:original.type,dataBase64:await base64(original)}:null,
  });
  if(!value?.stored||!Number.isInteger(value.media?.portrait)||value.media.portrait!==revisions.current.portrait+1||
   original&&value.media.source!==revisions.current.source+1)
   throw Error('Salvataggio immagine non confermato');
  revisions.current.portrait=value.media.portrait;
  if(original){revisions.current.source=value.media.source;pendingSource.current=null;}
  return {publicUrl:root+'portrait/content#'+value.media.portrait};
 }
 return <section aria-label={'Immagine personale di '+entityName} className="space-y-4">
  {loading?<p role="status">Caricamento immagine personale…</p>:error?<p role="alert">{error}</p>:
   <fieldset disabled={!canEdit}>
    <ImageCropCore bucket="aruba-personal-portraits" storagePath={entityId+'.jpg'}
     uploadLabel={'Seleziona il ritratto di '+entityName}
     existingImageUrl={source??portrait} cropShape="rect" aspect={1} preserveSource
     uploadSource={blob=>upload('source',blob)} uploadCropped={blob=>upload('portrait',blob)}
     onUploaded={(url,extra)=>{
      if(!alive.current)return;
      const sourceUrl=revisions.current.source?root+'source/content#'+revisions.current.source:undefined;
      setPortrait(url);if(sourceUrl)setSource(sourceUrl);
      onPortraitChange({portraitImageUrl:url,...(sourceUrl?{portraitSourceImageUrl:sourceUrl}:{}),
       portraitCropArea:extra?.cropArea??null});
     }}/>
   </fieldset>}
 </section>;
}
