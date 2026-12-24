import {useCallback,useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import type {Editor} from '@tiptap/react';
import {ClipboardTextIcon as ClipboardPaste} from '@phosphor-icons/react';
import {usePortalContainer} from '../../ui/portal-container';
import {placeFloatingNoteUI} from './noteFloatingPosition';
import {getNoteImageClipboard,NOTE_IMAGE_COPIED_EVENT} from './noteImageActions';

type Request={x:number;y:number};
const ITEM='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[var(--dash-text)] hover:bg-[var(--dash-surface-2)]';
/** Right-click in any editable note tab offers "Incolla" for a note image
 * previously copied with "Copia immagine". Reuses the same canonical source;
 * no new upload and no duplicated binary. */
export function NotePasteMenu({editor,canPaste}:{editor:Editor;canPaste:boolean}){
 const portal=usePortalContainer();
 const [request,setRequest]=useState<Request|null>(null);
 const [clipboardSrc,setClipboardSrc]=useState<string|null>(getNoteImageClipboard());
 const close=useCallback(()=>setRequest(null),[]);
 useEffect(()=>{
  const onCopied=(event:Event)=>setClipboardSrc((event as CustomEvent<{src:string}>).detail?.src??getNoteImageClipboard());
  window.addEventListener(NOTE_IMAGE_COPIED_EVENT,onCopied);
  return()=>window.removeEventListener(NOTE_IMAGE_COPIED_EVENT,onCopied);
 },[]);
 useEffect(()=>{
  if(!canPaste||!clipboardSrc)return;
  const open=(event:MouseEvent)=>{
   const target=event.target as Element|null;
   if(target instanceof HTMLImageElement)return;                 // image menu handles images
   if(target?.closest('[data-note-image-menu]'))return;
   if(target?.closest('[data-note-points-menu="true"],.tiptap-inline-points-widget'))return;
   event.preventDefault();
   setRequest({x:event.clientX,y:event.clientY});
  };
  const root=editor.view.dom;
  root.addEventListener('contextmenu',open);
  return()=>root.removeEventListener('contextmenu',open);
 },[editor,canPaste,clipboardSrc]);
 useEffect(()=>{
  if(!request)return;
  const outside=(event:PointerEvent)=>{if(!(event.target as Element|null)?.closest('[data-note-paste-menu]'))close();};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}};
  document.addEventListener('pointerdown',outside,true);
  window.addEventListener('keydown',key,true);
  return()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('keydown',key,true);};
 },[request,close]);
 if(!request||!canPaste||!clipboardSrc)return null;
 const placed=placeFloatingNoteUI({left:request.x,right:request.x+2,top:request.y,bottom:request.y},224,80,6);
 const paste=()=>{
  if(!clipboardSrc)return;
  editor.chain().focus().insertContent({type:'image',attrs:{src:clipboardSrc,alt:''}}).run();
  close();
 };
 return createPortal(
  <div role="menu" aria-label="Incolla" data-note-paste-menu="true" data-note-contextual-ui="true"
   className="w-56 rounded-lg border border-[var(--dash-border-soft)] bg-[var(--dash-panel)] p-1 shadow-lg"
   style={{position:'fixed',left:placed.left,top:placed.top,zIndex:9998}}>
   <button type="button" role="menuitem" className={ITEM} onMouseDown={e=>e.preventDefault()} onClick={paste}>
    <ClipboardPaste className="h-3.5 w-3.5"/>Incolla
   </button>
  </div>,portal??document.body);
}
