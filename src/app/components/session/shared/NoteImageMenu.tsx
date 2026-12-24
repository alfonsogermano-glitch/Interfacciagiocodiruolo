import {useCallback,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {Editor} from '@tiptap/react';
import {ClipboardIcon as Clipboard,DownloadSimpleIcon as Download,TrashIcon as Trash2} from '@phosphor-icons/react';
import {usePortalContainer} from '../../ui/portal-container';
import {placeFloatingNoteUI} from './noteFloatingPosition';
import {copyNoteImage,downloadNoteImage} from './noteImageActions';
import {NOTE_IMAGE_MAP_DRAG_TYPE,noteImageMapSource,useNoteImageMap} from './NoteImageMapContext';
import {ConfirmDialog} from '../../shared/ConfirmDialog';

type Request={pos:number;src:string;x:number;y:number};
const ITEM='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[var(--dash-text)] hover:bg-[var(--dash-surface-2)] disabled:opacity-50';
/* Same style as note-list "Sposta nel cestino". */
const DELETE_ITEM='flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-sm text-red-300 hover:bg-[var(--dash-danger-bg)] disabled:opacity-50';
export function NoteImageMenu({editor,canDelete}:{editor:Editor;canDelete:boolean}){
 const portal=usePortalContainer();
 const map=useNoteImageMap();
 const [request,setRequest]=useState<Request|null>(null);
 const [confirmDelete,setConfirmDelete]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const active=useRef(0);
 const close=useCallback(()=>{active.current++;setRequest(null);setConfirmDelete(false);setBusy(false);setError(null);},[]);
 /* Image menu opens ONLY on right-click. No left-click opening. */
 useEffect(()=>{
  const open=(event:MouseEvent)=>{
   const target=event.target;
   if(!(target instanceof HTMLImageElement)||!editor.view.dom.contains(target))return;
   let pos:number,node;
   try{pos=editor.view.posAtDOM(target,0);node=editor.state.doc.nodeAt(pos);}catch{return;}
   if(node?.type.name!=='image')return;
   event.preventDefault();
   active.current++;setError(null);setBusy(false);setConfirmDelete(false);
   setRequest({pos,src:String(node.attrs.src),x:event.clientX,y:event.clientY});
  };
  const root=editor.view.dom;
  root.addEventListener('contextmenu',open);
  return()=>{root.removeEventListener('contextmenu',open);active.current++;};
 },[editor]);
 /* "Canc" (Delete) on a selected image asks for confirmation; do not delete silently. */
 useEffect(()=>{
  if(!canDelete)return;
  const key=(event:KeyboardEvent)=>{
   if(event.key!=='Delete'&&event.key!=='Backspace')return;
   if(event.metaKey||event.ctrlKey||event.altKey)return;
   if(!editor.isActive('image'))return;
   const sel=editor.state.selection;
   const node=editor.state.doc.nodeAt(sel.from);
   if(node?.type.name!=='image')return;
   event.preventDefault();event.stopPropagation();
   const rect=editor.view.coordsAtPos(sel.from);
   active.current++;setError(null);setBusy(false);
   setRequest({pos:sel.from,src:String(node.attrs.src),x:rect.left,y:rect.top});
   setConfirmDelete(true);
  };
  const root=editor.view.dom;
  root.addEventListener('keydown',key,true);
  return()=>root.removeEventListener('keydown',key,true);
 },[editor,canDelete]);
 /* Drag to map */
 useEffect(()=>{
  if(!map?.enabled)return;
  const start=(event:DragEvent)=>{
   const image=event.target;
   if(!(image instanceof HTMLImageElement)||!event.dataTransfer)return;
   const src=image.getAttribute('src')??'';
   if(!noteImageMapSource(src,map.campaignId))return;
   event.stopPropagation();
   const rect=image.getBoundingClientRect();
   event.dataTransfer.clearData();
   event.dataTransfer.effectAllowed='copy';
   event.dataTransfer.setData(NOTE_IMAGE_MAP_DRAG_TYPE,JSON.stringify({
    campaignId:map.campaignId,src,width:image.naturalWidth,height:image.naturalHeight,
    grabX:(event.clientX-rect.left)/Math.max(1,rect.width),grabY:(event.clientY-rect.top)/Math.max(1,rect.height),
   }));
   close();
  };
  const root=editor.view.dom;
  root.addEventListener('dragstart',start,true);
  return()=>root.removeEventListener('dragstart',start,true);
 },[editor,map?.enabled,map?.campaignId,close]);
 useEffect(()=>{
  if(!request)return;
  const outside=(event:PointerEvent)=>{
   if((event.target as Element|null)?.closest('[data-note-image-menu],[data-note-image-confirm]'))return;
   if(event.target===document)return;
   close();
  };
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}};
  const changed=({transaction}:{transaction:{docChanged:boolean}})=>{if(transaction.docChanged)close();};
  document.addEventListener('pointerdown',outside,true);
  window.addEventListener('keydown',key,true);
  editor.on('transaction',changed);
  return()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',key,true);editor.off('transaction',changed);};
 },[request,editor,close]);
 const run=async(action:(src:string)=>Promise<void>)=>{
  if(busy||!request)return;
  const op=++active.current;setBusy(true);setError(null);
  try{await action(request.src);if(op===active.current)close();}
  catch(e){if(op===active.current){setBusy(false);setError(e instanceof Error?e.message:'Operazione immagine non riuscita.');}}
 };
 const remove=()=>{
  if(!request)return;
  const node=editor.state.doc.nodeAt(request.pos);
  if(!canDelete||node?.type.name!=='image'||node.attrs.src!==request.src){close();return;}
  // Only remove this document node. SQL keeps shared bytes and Undo grace.
  editor.chain().focus().deleteRange({from:request.pos,to:request.pos+node.nodeSize}).run();
  close();
 };
 const requestDelete=()=>setConfirmDelete(true);
 const confirmDialog=<div data-note-image-confirm="true" data-note-contextual-ui="true" style={{position:'fixed',inset:0,zIndex:10000}}><ConfirmDialog
   title="Eliminare l'immagine?"
   message="L'immagine verrà rimossa da questa nota. Puoi annullare con Undo. L'immagine memorizzata non viene eliminata se è usata altrove."
   confirmLabel="Elimina immagine"
   cancelLabel="Annulla"
   danger
   onConfirm={remove}
   onCancel={()=>setConfirmDelete(false)}
  /></div>;
 if(!request)return null;
 const placed=placeFloatingNoteUI({left:request.x,right:request.x+2,top:request.y,bottom:request.y},224,180,6);
 return createPortal(<>
  <div role="menu" aria-label="Menu immagine" data-note-image-menu="true" data-note-contextual-ui="true"
   className="w-56 rounded-lg border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-1 shadow-lg"
   style={{position:'fixed',left:placed.left,top:placed.top,zIndex:9997}}>
   <button type="button" role="menuitem" disabled={busy} className={ITEM} onMouseDown={e=>e.preventDefault()}
    onClick={()=>void run(downloadNoteImage)}><Download className="h-3.5 w-3.5"/>Scarica immagine</button>
   <button type="button" role="menuitem" disabled={busy} className={ITEM} onMouseDown={e=>e.preventDefault()}
    onClick={()=>void run(copyNoteImage)}><Clipboard className="h-3.5 w-3.5"/>Copia immagine</button>
   {canDelete&&<button type="button" role="menuitem" disabled={busy} className={DELETE_ITEM} style={{color:'#fca5a5'}} onMouseDown={e=>e.preventDefault()}
    onClick={requestDelete}><Trash2 className="h-4 w-4"/>Elimina immagine</button>}
   {map?.enabled&&noteImageMapSource(request.src,map.campaignId)&&
    <p className="px-2 py-1 text-xs text-[var(--dash-muted)]">Puoi trascinare e rilasciare l'immagine sulla mappa di gioco</p>}
   {busy&&<p role="status" className="px-2 text-xs">Operazione in corso…</p>}
   {error&&<p role="alert" className="px-2 text-xs text-[var(--dash-danger-text)]">{error}</p>}
  </div>
  {confirmDelete&&canDelete&&confirmDialog}
 </>,portal??document.body);
}
