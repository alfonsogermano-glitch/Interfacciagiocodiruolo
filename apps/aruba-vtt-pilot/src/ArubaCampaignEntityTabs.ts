import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useArubaCampaignNotesContext} from './ArubaCampaignNotesContext';
import {moveArubaEntityNote} from './ArubaCampaignNotesEndpoints.mjs';
import {CampaignNoteConflict,changeArubaCampaignNoteScope} from './campaign-notes-client.mjs';
import {notifyCampaignNotesChanged,subscribeCampaignNotesChanged} from './campaign-notes-events.mjs';
import {prepareNoteImage,uploadNoteImage} from './note-image-client.mjs';
import {mergeAuthorizedCampaignNotes} from './campaign-note-snapshot.mjs';
import {subscribeCampaignPresence} from './campaign-presence-stream.mjs';
import {holdConflictedNoteDraft,readConflictedNoteDraft,forgetConflictedNoteDraft,
 overlayAuthorizedNoteDrafts,pruneUnauthorizedNoteDrafts} from './campaign-note-conflict-drafts.mjs';
import {
 listArubaEntityNotes,createArubaEntityNote,saveArubaEntityNote,archiveArubaEntityNote,setArubaSubtabOrder,
} from './ArubaCampaignNotesEndpoints.mjs';
type BaseTab={id:string;label:string};
type Note={id:string;tab_name:string;content:string;content_rich:Record<string,unknown>|null;
 position:number;hidden:boolean;visibility:'all'|'private';folder_id:string|null;tab_order:string[]|null;
   owner_profile_id:string|null;creator_profile_id?:string|null;title_icon?:string|null;updated_at?:string;
   revision?:string};
type Params={
 entityType?:string;entityId?:string|null;campaignId?:string|null;accessToken?:string|null;
 canEdit?:boolean;enabled?:boolean;baseTabs:BaseTab[];
 savedTabOrder?:string[];onPersistTabOrder?:(order:string[])=>void;
};
/** Aruba adapter for the original EntityTabBar + EntityDetailView tab contract.
 * The original sources remain unchanged, while Supabase/realtime are replaced
 * by owner-scoped cookie endpoints. Nested tabs and drag order use a two-level model.
 * Note the save queue is per-note, so concurrent edits never reorder writes.
 */
export function useEntityTabs({
 entityType,entityId,campaignId,canEdit=true,enabled=true,baseTabs,savedTabOrder,onPersistTabOrder,
}:Params){
 const notesContext=useArubaCampaignNotesContext();
 const nested=entityType==='note';
 const currentUserId=notesContext.userId;
  const mayEdit=(note:Note)=>notesContext.isGm||
   (!!currentUserId&&note.owner_profile_id===currentUserId);
  const privacyOwner=(note:Note)=>nested?note.owner_profile_id:
   Object.hasOwn(note,'creator_profile_id')?note.creator_profile_id:note.owner_profile_id;
 const canCreate=notesContext.isGm||(!nested&&!!currentUserId)||canEdit;
 const parentId=nested?entityId:null;
 const scopeCharacterId=nested?entityId:campaignId;
 const scopeCampaignId=notesContext.campaignId??campaignId;
 const supported=notesContext.enabled&&enabled&&
  (entityType==='campaign'||entityType==='note')&&
   !!entityId&&!!scopeCampaignId&&!!scopeCharacterId&&!!currentUserId;
 const [customTabs,setCustomTabs]=useState<Note[]>([]);
 const [tabOrder,setTabOrder]=useState<string[]>(savedTabOrder??baseTabs.map(t=>t.id));
 const [currentTab,setCurrentTab]=useState(baseTabs[0]?.id??'');
 const [pendingFocusTabId,setPendingFocusTabId]=useState<string|null>(null);
 const [renamingTabId,setRenamingTabId]=useState<string|null>(null);
 const [renameDraft,setRenameDraft]=useState('');
 const [openMenuTabId,setOpenMenuTabId]=useState<string|null>(null);
 const [confirmDeleteTabId,setConfirmDeleteTabId]=useState<string|null>(null);
 const [draggedTabId,setDraggedTabId]=useState<string|null>(null);
 const [dragOverId,setDragOverId]=useState<string|null>(null);
 const dragOverIdRef=useRef<string|null>(null);
 const pointerStartRef=useRef<{x:number;y:number;tabId:string}|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [revisionSupported,setRevisionSupported]=useState(false);
 const tabsContainerRef=useRef<HTMLDivElement|null>(null);
 const notesRef=useRef<Note[]>([]);
  const queueRef=useRef<Map<string,Promise<unknown>>>(new Map());
  const conflictedRef=useRef<Set<string>>(new Set());
  const pendingRef=useRef<Set<string>>(new Set());
 const generation=useRef(0);
 const setNotes=(value:Note[]|((current:Note[])=>Note[]))=>{
  const next=typeof value==='function'?value(notesRef.current):value;
  notesRef.current=next;
  setCustomTabs(next);
 };
  useEffect(()=>{
   const seq=++generation.current;setNotes([]);setError(null);setRevisionSupported(false);
  if(!supported)return;
   void listArubaEntityNotes(fetch,scopeCampaignId!,scopeCharacterId!,parentId).then(notes=>{
    if(seq!==generation.current)return;
    setRevisionSupported(notes.some(note=>typeof note.revision==='string'));
    pruneUnauthorizedNoteDrafts(currentUserId,scopeCampaignId,parentId,notes);
    const authorized=overlayAuthorizedNoteDrafts(currentUserId,scopeCampaignId,notes) as Note[];
    for(const note of notes){
     if(readConflictedNoteDraft(currentUserId,scopeCampaignId,note.id))
      conflictedRef.current.add(note.id);
    }
    if(conflictedRef.current.size)setError(new CampaignNoteConflict().message);
    setNotes(authorized);
  }).catch(e=>{if(seq===generation.current)setError(e instanceof Error?e.message:'Errore caricamento Note');});
  return ()=>{generation.current++;};
 },[supported,scopeCampaignId,scopeCharacterId,parentId]);
 const orderedTabs=useMemo(()=>{
  const merged=[
   ...baseTabs.map(t=>({...t,isCustom:false,hidden:false})),
    ...customTabs.map(n=>({id:n.id,label:n.tab_name,isCustom:true,hidden:nested?n.visibility==='private':n.hidden})),
  ];
  const sequence=[...tabOrder,...customTabs.map(n=>n.id).filter(id=>!tabOrder.includes(id))];
  return merged.sort((a,b)=>{
   const ai=sequence.indexOf(a.id),bi=sequence.indexOf(b.id);
   return (ai<0?100000:ai)-(bi<0?100000:bi);
  });
  },[baseTabs,customTabs,tabOrder,nested]);
  // Opening a container with existing subtabs selects its first available
  // tab without focusing the editor or stealing a still-valid selection.
  useEffect(()=>{
   if(!nested||orderedTabs.some(tab=>tab.id===currentTab))return;
   setCurrentTab(orderedTabs[0]?.id??'');
  },[nested,orderedTabs.map(tab=>tab.id).join('|'),currentTab]);
 const byId=(id:string)=>notesRef.current.find(n=>n.id===id);
 const fail=(e:unknown)=>setError(e instanceof Error?e.message:'Operazione nota non riuscita');
  const enqueue=(id:string,task:()=>Promise<unknown>)=>{
   const previous=queueRef.current.get(id)??Promise.resolve();
   pendingRef.current.add(id);
   const next=previous.catch(()=>{}).then(()=>{
    if(conflictedRef.current.has(id))throw new CampaignNoteConflict();
    return task();
   }).catch(error=>{
    if(error instanceof CampaignNoteConflict){
     conflictedRef.current.add(id);
     const draft=byId(id);
     if(draft)holdConflictedNoteDraft(currentUserId,scopeCampaignId,draft,parentId);
    }
    throw error;
   }).finally(()=>{
    if(queueRef.current.get(id)===next)pendingRef.current.delete(id);
   });
   queueRef.current.set(id,next);

  void next.catch(fail);
  return next;
 };
  const persist=(id:string,changes:Partial<Note>)=>{
   if(!supported)return Promise.resolve();
   const note=byId(id);if(!note||!mayEdit(note))return Promise.resolve();
   const updated={...note,...changes};
   setNotes(prev=>prev.map(n=>n.id===id?updated:n));
   if(conflictedRef.current.has(id)){
    holdConflictedNoteDraft(currentUserId,scopeCampaignId,updated,parentId);
    fail(new CampaignNoteConflict());return Promise.resolve();
   }
   return enqueue(id,async()=>{
    let latest=byId(id)??updated;
    if(privacyOwner(latest)!==currentUserId){
     // A privileged content edit must carry the author's current privacy,
     // never a stale local visibility snapshot from before their last change.
     const canonical=(await listArubaEntityNotes(fetch,scopeCampaignId!,scopeCharacterId!,parentId))
      .find(note=>note.id===id);
     if(!canonical)throw Error('Nota non disponibile o non autorizzata');
     latest={...latest,visibility:canonical.visibility};
     setNotes(rows=>rows.map(note=>note.id===id?{...note,visibility:canonical.visibility}:note));
    }
     const confirmed=await saveArubaEntityNote(fetch,scopeCampaignId!,scopeCharacterId!,id,latest);
     if(latest.revision!==undefined){
      // Only advance the token; never replace newer optimistic editor content.
      setNotes(rows=>rows.map(row=>row.id===id?{...row,revision:confirmed}:row));
     }
   });
  };
  const reloadCustomTabs=useCallback(async()=>{
   if(!supported){setNotes([]);return;}
   try{
    const remote=(await listArubaEntityNotes(fetch,scopeCampaignId!,scopeCharacterId!,parentId)) as Note[];
    if(remote.some(note=>typeof note.revision==='string'))setRevisionSupported(true);
    pruneUnauthorizedNoteDrafts(currentUserId,scopeCampaignId,parentId,remote);
    const authorizedIds=new Set(remote.map(note=>note.id));
    for(const note of notesRef.current){
     if(!authorizedIds.has(note.id)&&conflictedRef.current.has(note.id)){
      conflictedRef.current.delete(note.id);
      forgetConflictedNoteDraft(currentUserId,scopeCampaignId,note.id);
     }
    }
    setNotes(local=>{
     const protectedIds=new Set([...pendingRef.current,...conflictedRef.current]);
     return mergeAuthorizedCampaignNotes(overlayAuthorizedNoteDrafts(currentUserId,scopeCampaignId,remote),
      local,protectedIds);
    });
    if(conflictedRef.current.size===0)setError(null);
   }
  catch(e){fail(e);}
 },[supported,scopeCampaignId,scopeCharacterId,parentId]);
  useEffect(()=>{
   if(!supported)return;
   return subscribeCampaignNotesChanged(scopeCampaignId,reloadCustomTabs);
  },[supported,scopeCampaignId,reloadCustomTabs]);
  useEffect(()=>{
   if(!supported||!revisionSupported)return;
   // Reuse the authorized campaign SSE stream. No Note payload is broadcast;
   // the member-scoped API read rechecks permission before merging.
   return subscribeCampaignPresence(scopeCampaignId!,participants=>{
    // A revoked membership closes the stream. Its empty presence snapshot
    // must recheck the Note endpoint even if no campaign-changed event arrives.
    if(!participants.some(person=>person.id===currentUserId))void reloadCustomTabs();
   }, {onChange:reloadCustomTabs});
  },[supported,revisionSupported,scopeCampaignId,currentUserId,reloadCustomTabs]);
 const handleAddCustomTab=async(tabName='Nuova tab',opts?:{hidden?:boolean;visibility?:'all'|'private'})=>{
  if(!supported||!canCreate)return;
  if(opts?.hidden&&!notesContext.isGm)return;
  try{
   const row=await createArubaEntityNote(fetch,scopeCampaignId!,scopeCharacterId!,tabName,parentId,
    nested?undefined:(opts?.hidden?'gm':'shared')) as Note;
   setNotes(prev=>[...prev,row]);
   setTabOrder(prev=>[...prev,row.id]);
   if(opts?.hidden||opts?.visibility==='private')
    await persist(row.id,{hidden:opts.hidden??false,visibility:opts.visibility??'all'});
   setCurrentTab(row.id);setPendingFocusTabId(row.id);setRenameDraft(row.tab_name);
   setRenamingTabId(row.id);setError(null);
  }catch(e){fail(e);}
 };
 const handleDuplicateCustomTab=async(id:string)=>{
  if(!supported)return;
  const source=byId(id);if(!source||!mayEdit(source))return;
  try{
   const created=await createArubaEntityNote(fetch,scopeCampaignId!,scopeCharacterId!,source.tab_name+' (copia)',parentId,nested?undefined:(source.hidden?'gm':'shared')) as Note;
   const cloned={...created,content:source.content,content_rich:source.content_rich,
    hidden:source.hidden,visibility:source.visibility,position:source.position+1};
    const revision=await saveArubaEntityNote(fetch,scopeCampaignId!,scopeCharacterId!,created.id,cloned);
    setNotes(prev=>[...prev,cloned.revision===undefined?cloned:{...cloned,revision}]);
   setTabOrder(prev=>[...prev,created.id]);setCurrentTab(created.id);
   setError(null);
  }catch(e){fail(e);}
 };
 const handleRenameCustomTab=async(id:string)=>{
  const next=renameDraft.trim();setRenamingTabId(null);
  if(!next||next.length>120)return;
  try{await persist(id,{tab_name:next});}catch(e){fail(e);}
 };
  const handleToggleHideCustomTab=(id:string)=>{
   const note=byId(id);
    if(!supported||!notesContext.isGm||!note)return;
    if(nested){
     if(privacyOwner(note)!==currentUserId){setError('Solo il GM autore della nota può cambiare la visibilità delle tab');return;}
     void handleSetNoteVisibility(id,note.visibility==='private'?'all':'private').catch(fail);
     return;
    }
   const author=Object.hasOwn(note,'creator_profile_id')?note.creator_profile_id:note.owner_profile_id;
   if(author!==currentUserId){setError('Solo il GM autore può cambiare la visibilità della propria nota');return;}
  const target=note.hidden?'shared':'gm';
  void enqueue(id,async()=>{
   await changeArubaCampaignNoteScope(fetch,scopeCampaignId!,id,target);
   // Original GM/show move resets both privacy and incompatible folder.
   // Reconcile with authorized server list so no stale leaf is exposed.
   await reloadCustomTabs();
   notifyCampaignNotesChanged(scopeCampaignId!);
   if(currentTab===id)setCurrentTab('');
  });
 };
  const handleSetNoteVisibility=async(id:string,visibility:'all'|'private')=>{
   const note=byId(id);
   if(!supported||!note||!mayEdit(note))throw Error('Privacy della nota non modificabile');
   const author=privacyOwner(note);
   if(author!==currentUserId)throw Error('Solo l’autore può cambiare la privacy della nota');
   const previous=note.visibility;
   try{await persist(id,{visibility});}
   catch(e){
    setNotes(rows=>rows.map(row=>row.id===id&&row.visibility===visibility?{...row,visibility:previous}:row));
    throw e;
   }
  };
 const handlePersistSubTabOrder=(id:string,order:string[])=>{
  const note=byId(id);
  if(!supported||nested||!note||!mayEdit(note))return;
  const updated={...note,tab_order:order};
  setNotes(prev=>prev.map(n=>n.id===id?updated:n));
  void enqueue(id,async()=>{
   await setArubaSubtabOrder(fetch,scopeCampaignId!,scopeCharacterId!,id,order);
  });
 };
 const handleDeleteCustomTab=async(id:string)=>{
  setConfirmDeleteTabId(null);
  const note=byId(id);
  if(!supported||!note||!mayEdit(note))return;
  try{
   const pending=queueRef.current.get(id);
   if(pending)await pending;
   await archiveArubaEntityNote(fetch,scopeCampaignId!,scopeCharacterId!,id);
   setNotes(prev=>prev.filter(n=>n.id!==id));
   setTabOrder(prev=>prev.filter(x=>x!==id));
   if(currentTab===id)setCurrentTab(baseTabs[0]?.id??'');
   setError(null);
   notifyCampaignNotesChanged(scopeCampaignId!);
  }catch(e){fail(e);}
 };
 const handleCustomTabContentChange=(id:string,content:string)=>{
  const note=byId(id);if(!note||!mayEdit(note))return;
  void persist(id,{content});
 };
 const handleCustomTabRichContentChange=(id:string,contentRich:Record<string,unknown>)=>{
  if(!byId(id)||!mayEdit(byId(id)!))return;
  // No unsent debounce timer: editor unmount/navigation must not drop the
  // most recent JSON. The serialized queue always sends the newest snapshot.
  void persist(id,{content_rich:contentRich});
 };
 const handlePointerDownTab=(e:React.PointerEvent,tabId:string)=>{
  if(!supported||!canEdit||renamingTabId===tabId)return;
  const target=e.target as HTMLElement;
  if(target.closest('[data-no-drag]')||target.closest('input'))return;
  pointerStartRef.current={x:e.clientX,y:e.clientY,tabId};
 };
 useEffect(()=>{
  if(!supported||!canEdit)return;
  const handleMove=(e:PointerEvent)=>{
   if(draggedTabId){
    const container=tabsContainerRef.current;
    if(!container)return;
    let target:string='END';
    for(const el of Array.from(container.querySelectorAll<HTMLElement>('[data-tab-id]'))){
     const rect=el.getBoundingClientRect();
     if(e.clientX<rect.left+rect.width/2){target=el.dataset.tabId??'END';break;}
    }
    dragOverIdRef.current=target;setDragOverId(target);
    return;
   }
   const start=pointerStartRef.current;
   if(!start)return;
   const dx=e.clientX-start.x,dy=e.clientY-start.y;
   if(Math.hypot(dx,dy)>6)setDraggedTabId(start.tabId);
  };
  const handleUp=()=>{
   if(draggedTabId){
    const before=orderedTabs.map(t=>t.id);
    const target=dragOverIdRef.current;
    if(target!==draggedTabId){
     const order=before.filter(id=>id!==draggedTabId);
     const idx=target&&target!=='END'?order.indexOf(target):-1;
     order.splice(idx<0?order.length:idx,0,draggedTabId);
     if(order.join('|')!==before.join('|')){
      setTabOrder(order);
      onPersistTabOrder?.(order);
     }
    }
   }
   setDraggedTabId(null);setDragOverId(null);
   dragOverIdRef.current=null;pointerStartRef.current=null;
  };
  window.addEventListener('pointermove',handleMove);
  window.addEventListener('pointerup',handleUp);
  return ()=>{
   window.removeEventListener('pointermove',handleMove);
   window.removeEventListener('pointerup',handleUp);
  };
 },[supported,canEdit,draggedTabId,orderedTabs,onPersistTabOrder]);
 const selectTabByClick=(id:string)=>{
  if(orderedTabs.some(tab=>tab.id===id)){
   setCurrentTab(id);setPendingFocusTabId(id);setOpenMenuTabId(null);
  }
 };
 // Folder assignment still requires the original category authorization model.
  const handleMoveCustomTabToFolder=(id:string,folderId:string|null)=>{
  const note=byId(id);
  if(!supported||nested||!note||!mayEdit(note))return;
  void enqueue(id,async()=>{
   await moveArubaEntityNote(fetch,scopeCampaignId!,scopeCharacterId!,id,folderId);
   setNotes(prev=>prev.map(n=>n.id===id?{...n,folder_id:folderId}:n));
  });
  };
  const exportConflictedDraft=(id:string)=>{
   if(!conflictedRef.current.has(id))return;
   const note=byId(id);
   if(!note||!mayEdit(note))return;
   // Explicit user action only: no private Note is written to browser storage.
   const body=JSON.stringify({title:note.tab_name,contentRich:note.content_rich,
    content:note.content,revision:note.revision},null,2);
   const url=URL.createObjectURL(new Blob([body],{type:'application/json'}));
   const link=document.createElement('a');
   link.href=url;link.download=`bozza-nota-${id}.json`;
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
   return {
   getNoteImageUploader:(id:string)=>{
    const note=byId(id);
    return supported&&notesContext.noteImagesEnabled&&note&&mayEdit(note)?{
     prepare:prepareNoteImage,upload:(image:Parameters<typeof uploadNoteImage>[3])=>uploadNoteImage(fetch,scopeCampaignId!,id,image),
    }:undefined;
   },
  customTabs,tabOrder,orderedTabs,currentTab,setCurrentTab,pendingFocusTabId,
  selectTabByClick,clearPendingFocusTab:()=>setPendingFocusTabId(null),
  renamingTabId,setRenamingTabId,renameDraft,setRenameDraft,
  openMenuTabId,setOpenMenuTabId,confirmDeleteTabId,setConfirmDeleteTabId,
  draggedTabId,dragOverId,tabsContainerRef,
  handlePointerDownTab,handleAddCustomTab,
  handleDuplicateCustomTab,handleMoveCustomTabToFolder,
  handlePersistSubTabOrder,handleRenameCustomTab,
  handleToggleHideCustomTab,handleSetNoteVisibility,
  handleDeleteCustomTab,handleCustomTabContentChange,
    handleCustomTabRichContentChange,reloadCustomTabs,error,
    exportConflictedDraft:conflictedRef.current.has(currentTab)?()=>exportConflictedDraft(currentTab):undefined,
   canToggleTabVisibility:(id:string)=>{
    const note=byId(id);
     return !!note&&notesContext.isGm&&privacyOwner(note)===currentUserId;
   },
 };
}
export type UseEntityTabsResult=ReturnType<typeof useEntityTabs>;

export const canEditNote=(note:{owner_profile_id:string|null},userId:string|null|undefined,isGm:boolean)=>
 isGm||!!userId&&note.owner_profile_id===userId;
