import {useEffect,useRef,useState} from 'react';
import {useNoteImageUploader,type PreparedNoteImage} from './NoteImageUploadContext';
export function NativeNoteFilePicker({onChoose}:{onChoose:(src:string)=>boolean|void}){
 const uploader=useNoteImageUploader();
 const [image,setImage]=useState<PreparedNoteImage|null>(null);
 const [busy,setBusy]=useState<'prepare'|'upload'|null>(null);
 const [error,setError]=useState<string|null>(null);
 const generation=useRef(0);
 const inputRef=useRef<HTMLInputElement|null>(null);
 const running=useRef(false);
 useEffect(()=>()=>{generation.current++;},[]);
 const upload=async(prepared:PreparedNoteImage,op:number)=>{
  if(!uploader||op!==generation.current)return;
  setBusy('upload');
  const result=await uploader.upload(prepared);
  if(op!==generation.current){await result.release();return;}
  if(onChoose(result.src)===false){
   await result.release();
   throw Error('Il punto di inserimento non è più valido. Riapri il menu Immagine.');
  }
 };
 const select=async(file:File|undefined)=>{
  if(!file||!uploader||running.current)return;
  running.current=true;
  const op=++generation.current;
  setImage(null);setError(null);setBusy('prepare');
  try{
   const prepared=await uploader.prepare(file);
   if(op!==generation.current)return;
   setImage(prepared);
   await upload(prepared,op);
  }catch(e){if(op===generation.current)setError(e instanceof Error?e.message:'Inserimento immagine non riuscito');}
  finally{running.current=false;if(op===generation.current)setBusy(null);}
 };
 const insert=async()=>{
  if(!image||!uploader||running.current)return;
  running.current=true;
  const op=++generation.current;
  setError(null);setBusy('upload');
  try{
   await upload(image,op);
  }catch(e){if(op===generation.current)setError(e instanceof Error?e.message:'Caricamento non riuscito');}
   finally{running.current=false;if(op===generation.current)setBusy(null);}
 };
 if(!uploader)return null;
 return <div data-native-note-image-picker="true" className="flex flex-col gap-2">
  <p className="text-xs text-[var(--dash-muted)]">Solo una copia ottimizzata verrà salvata su Aruba. L’originale resta sul tuo PC.</p>
   <input ref={inputRef} aria-label="File immagine per la nota" type="file" accept="image/jpeg,image/png,image/webp"
    className="hidden"
    disabled={!!busy} onChange={event=>{void select(event.target.files?.[0]);event.target.value='';}}/>
  <button type="button" disabled={!!busy} onClick={()=>inputRef.current?.click()}
   className="rounded-md border border-[var(--dash-border-soft)] bg-[var(--dash-surface-2)] px-3 py-2 text-sm">Scegli file</button>
   {error&&image&&
   <button type="button" disabled={!!busy} onClick={()=>void insert()}
    style={{color:'var(--dash-bg)'}}
    className="rounded-md border border-[var(--dash-border-soft)] bg-[var(--dash-accent)] px-3 py-2 text-sm">
     Riprova inserimento
   </button>
   }
  {busy&&<p role="status" className="text-xs">{busy==='prepare'?'Ottimizzazione sul tuo dispositivo…':'Caricamento dell’immagine ottimizzata…'}</p>}
  {error&&<p role="alert" className="text-xs text-[var(--dash-danger-text)]">{error}</p>}
  <p className="text-xs text-[var(--dash-muted)]">Massimo 1600 px per lato e 512 KiB ottimizzati. Le mappe grandi non sono gestite qui.</p>
 </div>;
}
