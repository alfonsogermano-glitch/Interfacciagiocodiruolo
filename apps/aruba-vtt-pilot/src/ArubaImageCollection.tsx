import {useState} from 'react';
import {CheckCircleIcon as CheckCircle2,CircleNotchIcon as Loader2,TrashIcon as Trash2,XIcon as X} from '@phosphor-icons/react';
import {Tooltip,TooltipContent,TooltipTrigger} from '../../../src/app/components/ui/tooltip';

export type CollectionImage={
 id:string;name:string;imageDataUrl:string;thumbnailDataUrl?:string;
 usage:string[];confirmation:string;
};

/** Usage must come from the authorized server snapshot, never image names.
 * The server must recheck references atomically when deleting. */
export function ArubaImageCollection({images,campaignName,onSelect,onDelete,onClose}:{
 images:CollectionImage[];campaignName:string;
 onSelect:(image:CollectionImage)=>void;
 onDelete:(image:CollectionImage)=>Promise<void>;
 onClose:()=>void;
}){
 const [confirm,setConfirm]=useState<CollectionImage|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const close=()=>{if(!busy)onClose();};
 const remove=async()=>{
  if(!confirm||busy)return;
  setBusy(true);setError(null);
  try{await onDelete(confirm);setConfirm(null);}
  catch(e){setError(e instanceof Error?e.message:'Eliminazione non riuscita. Riprova.');}
  finally{setBusy(false);}
 };
 return <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 p-4" onClick={close}>
  <section role="dialog" aria-modal="true" aria-label="Raccolta immagini"
   onClick={e=>e.stopPropagation()}
   className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-5 text-[var(--dash-text)] shadow-2xl">
   <header className="mb-4 flex items-center justify-between gap-3">
    <h3 className="text-base font-semibold">Raccolta immagini</h3>
    <button type="button" disabled={busy} onClick={close} aria-label="Chiudi raccolta immagini"><X size={20}/></button>
   </header>
   <div className="min-h-0 overflow-y-auto">
    {!images.length?<p className="py-10 text-center">Nessuna immagine nella raccolta.</p>:
     <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
      {images.map(image=><div key={image.id} className="aruba-collection-tile relative">
       <button type="button" disabled={busy||!!confirm} aria-label={'Seleziona '+image.name}
        onClick={()=>onSelect(image)}
        className="block aspect-square w-full overflow-hidden rounded-[11px]">
        <img src={image.thumbnailDataUrl||image.imageDataUrl} alt="" className="block h-full w-full object-cover"/>
       </button>
       {image.usage.length>0&&<Tooltip><TooltipTrigger asChild>
        <span tabIndex={0} aria-label={`In uso nella campagna: ${campaignName}.`}
         className="absolute left-1 top-1 rounded-full bg-[var(--dash-panel)] p-1 text-[var(--dash-accent)]">
         <CheckCircle2 size={18}/>
        </span>
       </TooltipTrigger><TooltipContent>{`In uso nella campagna: ${campaignName}.`}</TooltipContent></Tooltip>}
       <Tooltip><TooltipTrigger asChild>
        <button type="button" disabled={busy||!!confirm} aria-label={'Elimina '+image.name}
         onClick={()=>{setError(null);setConfirm(image);}}
         className="absolute right-1 top-1 rounded-full bg-[var(--dash-panel)] p-1 text-[var(--dash-danger-menu,#f87171)]">
         <Trash2 size={18}/>
        </button>
       </TooltipTrigger><TooltipContent style={{color:'var(--dash-danger-menu,#f87171)'}}>Elimina immagine</TooltipContent></Tooltip>
      </div>)}
     </div>}
   </div>
   {confirm&&<section role="alertdialog" aria-modal="true" aria-labelledby="collection-delete-title"
    aria-describedby="collection-delete-warning"
    className="mt-4 rounded-xl border border-[var(--dash-border-soft)] bg-[var(--dash-bg)] p-4">
    <h4 id="collection-delete-title" className="font-semibold">Eliminare “{confirm.name}”?</h4>
    <p id="collection-delete-warning" className="mt-2 text-sm">
     {confirm.usage.length
      ?`Questa immagine è attualmente in uso nella campagna. Eliminandola, le viste che la utilizzano mostreranno uno spazio vuoto o l’immagine predefinita.`
      :'Questa immagine non risulta utilizzata. Verrà eliminata definitivamente dalla raccolta e non sarà più disponibile per nuove selezioni.'}
     {' '}Questa operazione non può essere annullata.
    </p>
    {error&&<p role="alert" className="mt-2 text-sm text-[var(--dash-danger-text)]">{error}</p>}
    <div className="mt-4 flex justify-end gap-3">
     <button type="button" autoFocus disabled={busy} onClick={()=>setConfirm(null)}>Annulla</button>
     <button type="button" disabled={busy} onClick={()=>void remove()}
      className="destructive-action inline-flex items-center gap-2">
      {busy?<Loader2 size={16} className="animate-spin"/>:<Trash2 size={16}/>}
      {busy?'Eliminazione…':'Elimina definitivamente'}
     </button>
    </div>
   </section>}
  </section>
 </div>;
}
