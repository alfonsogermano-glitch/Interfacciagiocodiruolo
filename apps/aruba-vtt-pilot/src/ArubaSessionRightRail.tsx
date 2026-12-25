import {ChatCircleDotsIcon,FileTextIcon,NoteIcon,DiceFiveIcon,MapTrifoldIcon,SwordIcon} from '@phosphor-icons/react';
import {useEffect,useRef,useState} from 'react';
import {Tooltip,TooltipContent,TooltipTrigger} from '../../../src/app/components/ui/tooltip';
import {isPrivateChatUnread,loadPrivateChatInbox} from './ArubaPrivateChatService';
import {loadChatMessages,loadLatestChatAt,readChatLastSeen,writeChatLastSeen} from './ArubaChatService';
import {subscribeChatRefresh} from './chat-event-refresh.mjs';
import {
  SESSION_NOTE_OPEN_EVENT, SESSION_NOTE_PICK_EVENT,
  type SessionNoteOpenRequest, type SessionNotePickRequest,
} from '../../../src/app/components/session/sessionNoteBrowserEvents';
/** Source-aligned icon order of original SessionRightSidebar.
 * Unsupported capabilities are genuinely disabled except the Aruba character list, never fake actions. */
const shared=[
 {id:'chat',label:'Chat',Icon:ChatCircleDotsIcon},
 {id:'characters',label:'Schede',Icon:FileTextIcon},
 {id:'notes',label:'Note',Icon:NoteIcon},
 {id:'dice',label:'Dadi',Icon:DiceFiveIcon},
] as const;
const gm=[
 {id:'encounters',label:'Incontri',Icon:MapTrifoldIcon},
 {id:'combat',label:'Combatti',Icon:SwordIcon},
] as const;
export function ArubaSessionRightRail({campaignId,userId,isGm,chatEnabled,notesEnabled,charactersEnabled,encountersEnabled,combatEnabled,activePanel,onToggleChat,onToggleNotes,onOpenNotes,onToggleCharacters,onToggleEncounters,onToggleCombat,onToggleDice}:{
  campaignId:string;userId:string;isGm:boolean;chatEnabled:boolean;notesEnabled:boolean;charactersEnabled:boolean;encountersEnabled:boolean;combatEnabled:boolean;
  activePanel:'chat'|'notes'|'characters'|'dice'|'encounters'|'combat'|null;onToggleChat:()=>void;onToggleNotes:()=>void;onOpenNotes:()=>void;onToggleCharacters:()=>void;onToggleEncounters:()=>void;onToggleCombat:()=>void;onToggleDice:()=>void;
}){
  const [privateUnread,setPrivateUnread]=useState(false);
  const [chatUnread,setChatUnread]=useState(false);
  // Refs keep the stream subscription stable while the open panel changes.
  const panelRef=useRef(activePanel);panelRef.current=activePanel;
  const privateRef=useRef(privateUnread);privateRef.current=privateUnread;
  useEffect(()=>{
   if(!chatEnabled||!campaignId||!userId)return;
   let cancelled=false,pending=false;
   const refresh=async()=>{
    if(cancelled||pending||document.visibilityState!=='visible')return;
    pending=true;
    try{
     const inbox=await loadPrivateChatInbox(campaignId);
     if(!cancelled)setPrivateUnread(inbox.some(message=>isPrivateChatUnread(message,userId)));
    }catch{ /* Keep the last confirmed state during a transient failure. */ }
    finally{pending=false;}
   };
   setPrivateUnread(false);
   const unsubscribe=subscribeChatRefresh(campaignId,refresh,{privateChat:true});
   const seen=()=>void refresh();
   const visible=()=>{if(document.visibilityState==='visible')void refresh();};
   window.addEventListener('hollowgate:private-chat-seen',seen);
   document.addEventListener('visibilitychange',visible);
   return ()=>{cancelled=true;unsubscribe();window.removeEventListener('hollowgate:private-chat-seen',seen);document.removeEventListener('visibilitychange',visible);};
  },[campaignId,userId,chatEnabled]);
  useEffect(()=>{
   if(!chatEnabled||!campaignId||!userId)return;
   let cancelled=false;
   const apply=async(seedOnly:boolean)=>{
    try{
     const rows=await loadChatMessages(campaignId);
     const latest=rows.at(-1)?.createdAt;
     if(cancelled||!latest)return;
     const seen=readChatLastSeen(campaignId);
     // A missing baseline is never a "new" message: seed it silently. This
     // also makes the immediate subscription refresh harmless.
     if(!seen){writeChatLastSeen(campaignId,latest);setChatUnread(false);return;}
     if(seedOnly){setChatUnread(false);return;}
     if(panelRef.current==='chat'&&!privateRef.current){
      writeChatLastSeen(campaignId,latest);setChatUnread(false);
     }else if(latest>seen)setChatUnread(true);
    }catch{ /* Keep the last confirmed indicator during a transient failure. */ }
   };
   void apply(true);
   const stop=subscribeChatRefresh(campaignId,()=>void apply(false));
   const onVisible=()=>{if(document.visibilityState==='visible')void apply(false);};
   document.addEventListener('visibilitychange',onVisible);
   return ()=>{cancelled=true;stop();document.removeEventListener('visibilitychange',onVisible);};
  },[campaignId,userId,chatEnabled]);
  // Map PDI double-click and linked-note requests open the original Notes panel.
  // The first event opens the route; the delivered re-dispatch reaches the
  // mounted SessionNotesPanel exactly like the original SessionRightSidebar.
  useEffect(()=>{
   if(!notesEnabled)return;
   const openNotePanel=(event:Event)=>{
    const request=(event as CustomEvent<SessionNoteOpenRequest>).detail;
    if(!request?.noteId||request.deliver)return;
    onOpenNotes();
    requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent(SESSION_NOTE_OPEN_EVENT,{detail:{...request,deliver:true}})));
   };
   const openNotePicker=(event:Event)=>{
    const request=(event as CustomEvent<SessionNotePickRequest>).detail;
    if(!request?.poiId||request.deliver)return;
    onOpenNotes();
    requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent(SESSION_NOTE_PICK_EVENT,{detail:{...request,deliver:true}})));
   };
   window.addEventListener(SESSION_NOTE_OPEN_EVENT,openNotePanel);
   window.addEventListener(SESSION_NOTE_PICK_EVENT,openNotePicker);
   return()=>{
    window.removeEventListener(SESSION_NOTE_OPEN_EVENT,openNotePanel);
    window.removeEventListener(SESSION_NOTE_PICK_EVENT,openNotePicker);
   };
  },[notesEnabled,onOpenNotes]);
  // Reading the chat clears the dot immediately, before the next server event.
  useEffect(()=>{
   if(!chatEnabled||!campaignId||activePanel!=='chat'||privateUnread)return;
   let cancelled=false;
   void (async()=>{
    try{
     const latest=await loadLatestChatAt(campaignId);
     if(cancelled||!latest)return;
     writeChatLastSeen(campaignId,latest);
     setChatUnread(false);
    }catch{ /* Keep the last confirmed indicator during a transient failure. */ }
   })();
   return ()=>{cancelled=true;};
  },[campaignId,chatEnabled,activePanel,privateUnread]);
  return <aside className="session-right-rail gm-sidebar"
  aria-label="Strumenti sessione" data-aruba-session-rail="true">
  {[...shared,...(isGm?gm:[])].map(({id,label,Icon})=>{
     const enabled=(id==='chat'&&chatEnabled)||(id==='notes'&&notesEnabled)||(id==='characters'&&charactersEnabled)||(id==='encounters'&&encountersEnabled)||(id==='combat'&&combatEnabled)||id==='dice';
    return <Tooltip key={id}><TooltipTrigger asChild><button type="button" aria-label={label}
      className={'session-rail-link'+(activePanel===id?' active':'')}
     aria-pressed={enabled?activePanel===id:undefined}
     disabled={!enabled}
      onClick={()=>{if(id==='chat'&&enabled)onToggleChat();
       if(id==='notes'&&enabled)onToggleNotes();
       if(id==='characters'&&enabled)onToggleCharacters();
       if(id==='encounters'&&enabled)onToggleEncounters();
      if(id==='combat'&&enabled)onToggleCombat();
       if(id==='dice')onToggleDice();}}>
      <span className="relative inline-flex">
       <Icon size={21} weight="duotone" aria-hidden="true"/>
       {id==='chat'&&privateUnread&&<span aria-label="Nuovi messaggi privati" className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-[var(--dash-accent)] ring-1 ring-[var(--dash-panel)]" />}
       {id==='chat'&&chatUnread&&<span data-chat-unread aria-label="Nuovi messaggi" className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[var(--dash-accent)] ring-1 ring-[var(--dash-panel)]" />}
      </span><span>{label}</span>
   </button></TooltipTrigger><TooltipContent side="left">{enabled?label:label+' · non ancora migrato'}</TooltipContent></Tooltip>;
  })}
 </aside>;
}
