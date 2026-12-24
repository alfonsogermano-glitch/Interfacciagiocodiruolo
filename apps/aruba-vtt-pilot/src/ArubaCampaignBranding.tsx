import {useEffect,useRef,useState} from 'react';
import {ImageCropUploadModal} from '../../../src/app/components/shared/ImageCropUploadModal';
import {ImageSun} from '../../../src/app/components/IconeImmagine';
import {Tooltip,TooltipContent,TooltipTrigger} from '../../../src/app/components/ui/tooltip';
import {visualAssetsStorage,type VisualAsset} from './ArubaVisualAssetsStorage';
import {setCampaignBranding} from './client.mjs';
import {imageBlobToPngDataUrl} from './ArubaImageEncoding';
import {ArubaImageCollection,type CollectionImage} from './ArubaImageCollection';

const UPLOAD_TYPES=new Set(['image/png','image/jpeg','image/webp','image/gif']);
const MAX_UPLOAD=6*1024*1024;
const LOGO_ASPECT=1;
const COVER_ASPECT=3.8;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTENT_URL=/^\/vtt\/campaigns\/([0-9a-f-]{36})\/visual-assets\/([0-9a-f-]{36})\/content$/i;

function assetIdFromUrl(url:string|null){
 if(!url)return null;
 const match=CONTENT_URL.exec(url);
 return match?match[2]:null;
}

/** Original crop/upload UI with the Aruba transport only. The cropped binary
 * is persisted as a campaign visual asset and immediately referenced by the
 * campaign row through the owner-only branding routine. No Supabase path is
 * reachable here; no mock state is used. */
export function ArubaCampaignBrandingDialog({campaignId,campaignName,kind,ownerId,existingImageUrl,otherImageUrl,onUpdated,onClose}:{
 campaignId:string;campaignName:string;kind:'logo'|'cover';ownerId:string;
 existingImageUrl:string|null;otherImageUrl:string|null;
 onUpdated:(campaign:{id:string;ownerId:string;name:string;description:string;ruleset:string;createdAt:string;updatedAt?:string;logoUrl?:string|null;coverImageUrl?:string|null})=>void;
 onClose:()=>void;
}){
 const isLogo=kind==='logo';
 const keptId=assetIdFromUrl(otherImageUrl);
 const uploadLabel=`Seleziona l'immagine di ${isLogo?'Logo Campagna':'Copertina della campagna'}`;
 // "Raccolta immagini" riusa gli asset grafici gia' caricati per la campagna:
 // la scelta ricarica il cropper sulla sorgente scelta, senza toccare il
 // riferimento salvato finche' l'utente non conferma.
 const [pickerOpen,setPickerOpen]=useState(false);
 const [collection,setCollection]=useState<CollectionImage[]|null>(null);
  const [pickedImageUrl,setPickedImageUrl]=useState<string|null>(null);
 const [sourceState,setSourceState]=useState<{sourceAssetId:string;cropAssetId:string;sourceUrl:string;cropArea:any}|null>(null);
 const [sourceReady,setSourceReady]=useState(false);
 const [sourceError,setSourceError]=useState<string|null>(null);
 const [cropAssetIds,setCropAssetIds]=useState<string[]>([]);
 const [deletedAny,setDeletedAny]=useState(false);
 const [sourceGeneration,setSourceGeneration]=useState(0);
 const pendingAssets=useRef<{url:string;sourceId:string;cropId:string}|null>(null);
 const sourceEndpoint=`/vtt/campaigns/${campaignId}/branding-source/${kind}`;
 useEffect(()=>{
  let active=true;
  fetch(sourceEndpoint,{credentials:'same-origin',cache:'no-store'}).then(async response=>{
   if(!response.ok)throw Error(`Lettura sorgente non riuscita (HTTP ${response.status})`);
   const data=await response.json();
   if(active){setSourceState(data.source);setCropAssetIds(data.cropAssetIds);setSourceReady(true);}
  }).catch(error=>{if(active)setSourceError(error.message);});
  return()=>{active=false;};
 },[sourceEndpoint]);
 const openCollection=()=>{
  setPickerOpen(true);
  if(collection!==null)return;
  fetch(`/vtt/campaigns/${campaignId}/visual-asset-collection`,{credentials:'same-origin',cache:'no-store'})
   .then(async response=>{
    if(!response.ok)throw Error(`Raccolta non disponibile (HTTP ${response.status})`);
    const data=await response.json();
    setCollection(data.items.filter((item:CollectionImage)=>!cropAssetIds.includes(item.id))
     .map((item:CollectionImage)=>({...item,imageDataUrl:`/vtt/campaigns/${campaignId}/visual-assets/${item.id}/content`})));
   })
   .catch(error=>{setSourceError(error.message);setPickerOpen(false);});
 };
 const uploadCropped=async(blob:Blob,context?:{sourceUrl:string;cropArea:any})=>{
  if(!context)throw Error('Posizione del ritaglio non disponibile');
  if(!UPLOAD_TYPES.has(blob.type))throw new Error('Formato immagine non valido');
  if(blob.size>MAX_UPLOAD)throw new Error('Immagine troppo grande (massimo 6 MB)');
  const unchangedSource=!pickedImageUrl&&context.sourceUrl===sourceState?.sourceUrl;
  if(pendingAssets.current?.url!==context.sourceUrl)pendingAssets.current={
   url:context.sourceUrl,
   sourceId:unchangedSource?sourceState!.sourceAssetId:assetIdFromUrl(pickedImageUrl)??crypto.randomUUID(),
   cropId:unchangedSource?sourceState!.cropAssetId:crypto.randomUUID(),
  };
  const pending=pendingAssets.current;
  let sourceAssetId=unchangedSource?sourceState!.sourceAssetId:assetIdFromUrl(pickedImageUrl);
  if(!sourceAssetId){
   const response=await fetch(context.sourceUrl);
   if(!response.ok)throw Error('Immagine originale non leggibile');
   const original=await response.blob();
   const source=await visualAssetsStorage.upsert({
    id:pending.sourceId,campaignId,name:'Sorgente '+(isLogo?'logo':'copertina')+' di '+campaignName,type:'other',
    imageDataUrl:await imageBlobToPngDataUrl(original,1600),
    thumbnailDataUrl:await imageBlobToPngDataUrl(original,256),createdAt:new Date().toISOString(),
   });
   sourceAssetId=source.id;
  }
  const asset:VisualAsset={
   id:pending.cropId,campaignId,
   name:(isLogo?'Logo di ':'Copertina di ')+campaignName,
   type:'other',imageDataUrl:await imageBlobToPngDataUrl(blob,isLogo?1024:1600),
   thumbnailDataUrl:await imageBlobToPngDataUrl(blob,256),createdAt:new Date().toISOString(),
  };
  const saved=await visualAssetsStorage.upsert(asset);
  const linked=await fetch(sourceEndpoint,{method:'PUT',credentials:'same-origin',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({sourceAssetId,cropAssetId:saved.id,cropArea:context.cropArea})});
  if(!linked.ok)throw Error(`Salvataggio sorgente non riuscito (HTTP ${linked.status})`);
  const list=await fetch('/vtt/campaigns',{credentials:'same-origin',cache:'no-store'});
  if(!list.ok)throw Error('Aggiornamento campagna non riuscito');
  const campaign=(await list.json()).campaigns.find((row:any)=>row.id===campaignId);
  if(!campaign)throw Error('Campagna non disponibile');
  onUpdated(campaign);
  onClose();
  return {publicUrl:saved.imageDataUrl};
 };
  const onRemove=async()=>{
  try{
   const campaign=await setCampaignBranding(fetch,campaignId,
    {logoAssetId:isLogo?null:keptId,coverAssetId:isLogo?keptId:null},ownerId);
   onUpdated(campaign);
  }finally{onClose();}
  };
 const deleteCollectionImage=async(image:CollectionImage)=>{
  const response=await fetch(`/vtt/campaigns/${campaignId}/visual-asset-collection/${image.id}`,{
   method:'DELETE',credentials:'same-origin',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({confirmation:image.confirmation})});
  const data=await response.json();
  if(!response.ok)throw Error(data.error??`Eliminazione non riuscita (HTTP ${response.status})`);
  setCollection(items=>items?.filter(item=>item.id!==image.id)??null);
  // The collection stays open after deletion. Refresh the source snapshot so
  // the editor behind cannot reuse a deleted source; a new pick can replace it.
  setDeletedAny(true);
  setPickedImageUrl(current=>current?.includes(image.id)?null:current);
  const sourceRead=await fetch(sourceEndpoint,{credentials:'same-origin',cache:'no-store'});
  if(sourceRead.ok){
   const data=await sourceRead.json();
   setSourceState(data.source);setCropAssetIds(data.cropAssetIds);
   setSourceGeneration(value=>value+1);
  }
  // Reload the authoritative campaign so no mounted editor resurrects a
  // deleted source or a stale branding reference.
  const list=await fetch('/vtt/campaigns',{credentials:'same-origin',cache:'no-store'});
  if(list.ok){
   const updated=(await list.json()).campaigns.find((row:any)=>row.id===campaignId);
   if(updated)onUpdated(updated);
  }
 };
  if(!sourceReady)return <div role="dialog" aria-label="Sorgente copertina" className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80">
   <div className="rounded-2xl bg-[var(--dash-panel)] p-6 text-[var(--dash-text)]">
    <p>{sourceError??'Caricamento immagine originale…'}</p><button onClick={onClose}>Chiudi</button>
   </div>
  </div>;
  return <>
  <ImageCropUploadModal key={'crop-'+sourceGeneration} bucket="aruba-campaign-branding"
   storagePath={campaignId+'/'+(isLogo?'logo.jpg':'cover.jpg')}
   cropShape="rect" aspect={isLogo?LOGO_ASPECT:COVER_ASPECT} uploadLabel={uploadLabel}
   existingImageUrl={pickedImageUrl??sourceState?.sourceUrl??(deletedAny?undefined:existingImageUrl??undefined)}
   existingCropArea={pickedImageUrl?undefined:sourceState?.cropArea}
   onPickFromCollection={openCollection}
   onUploaded={async()=>{}}
   uploadCropped={uploadCropped}
   onRemove={onRemove}
   onClose={onClose}
   />
  {pickerOpen&&collection!==null&&<ArubaImageCollection images={collection} campaignName={campaignName}
   onSelect={asset=>{setPickedImageUrl(asset.imageDataUrl);setPickerOpen(false);}}
   onDelete={deleteCollectionImage} onClose={()=>setPickerOpen(false)}/>}
  {pickerOpen&&collection===null&&<div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 p-4"
   onClick={()=>setPickerOpen(false)}>
   <div onClick={event=>event.stopPropagation()}
    className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-5 text-[var(--dash-text)] shadow-2xl">
    <div className="mb-4 flex items-center justify-between gap-3">
     <h3 className="text-base font-semibold">Raccolta immagini</h3>
     <button type="button" onClick={()=>setPickerOpen(false)} aria-label="Chiudi"
      className="rounded-full p-1 opacity-70 transition-opacity hover:opacity-100">✕</button>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto">
      <p className="py-10 text-center text-sm opacity-70">Caricamento…</p>
    </div>
   </div>
  </div>}
 </>;
}

/** Small toolbar button that opens the branding dialog. Kept separate from
 * the presentation so the original geometry stays untouched. */
export function ArubaCampaignBrandingButton({kind,onClick,title,Icon}:{kind:'logo'|'cover';onClick:()=>void;title:string;Icon:unknown}){
 return <Tooltip>
  <TooltipTrigger asChild>
   <button type="button" aria-label={title} onClick={onClick}
    className="absolute right-3 top-3 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--dash-border-soft)] bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70">
    <Icon className="h-[22px] w-[22px]" />
   </button>
  </TooltipTrigger>
  <TooltipContent>Come modificare l'immagine {kind==='logo'?'del logo':'della copertina'}</TooltipContent>
 </Tooltip>;
}
