import {useEffect,useRef,useState} from 'react';
import {DiceFiveIcon,ArrowDownIcon,ArrowUpIcon,XIcon} from '@phosphor-icons/react';
import {rollDiceFormula} from '../../../src/app/components/session/dice/diceEngine.ts';
import {
 addStandardQuickDie,buildQuickRollItems,clearQuickRoll,decrementQuickDie,
 type QuickRollEntry,
} from '../../../src/app/components/session/dice/diceQuickRollState.ts';
import type {RollResult} from '../../../src/app/components/session/dice/diceTypes.ts';
import {publishArubaRoll} from './ArubaChatDiceSession';
import {loadChatMessages,saveRollEntry} from './ArubaChatService';
import {ArubaDice3D} from './ArubaDice3D';
import {subscribeChatRefresh} from './chat-event-refresh.mjs';

const SIDES=[4,6,8,10,12,20,100] as const;
const MAX_SELECTED=1000;

/** Real legacy game rule engine; private browser-session preview until host transport is ready.
 * No fabricated server history or shared roll announcements. */
export function ArubaQuickDice({campaignId,userId,rollerName,chatEnabled}:{
 campaignId:string;userId:string;rollerName:string;chatEnabled:boolean;
}){
 const [entries,setEntries]=useState<QuickRollEntry[]>([]);
 const [paletteOpen,setPaletteOpen]=useState(false);
 const [historyOpen,setHistoryOpen]=useState(false);
 const [unread,setUnread]=useState(false);
 const [history,setHistory]=useState<RollResult[]>([]);
 const [sharedHistory,setSharedHistory]=useState<RollResult[]>([]);
 const [hiddenHistoryIds,setHiddenHistoryIds]=useState<Set<string>>(()=>new Set());
 const [error,setError]=useState<string|null>(null);
 const [animatedRoll,setAnimatedRoll]=useState<RollResult|null>(null);
 const pendingRollPublish=useRef<(()=>void)|null>(null);
 const knownRollIds=useRef<Set<string>>(new Set());
 const initialHistory=useRef(true);
 const historyOpenRef=useRef(historyOpen);historyOpenRef.current=historyOpen;
 const animationComplete=()=>{
  const publish=pendingRollPublish.current;
  pendingRollPublish.current=null;
  publish?.();
 };
 // Never show dice from a different campaign as part of this campaign.
 useEffect(()=>{
  setEntries([]);setHistory([]);setSharedHistory([]);setHiddenHistoryIds(new Set());setPaletteOpen(false);setHistoryOpen(false);setUnread(false);setError(null);setAnimatedRoll(null);
  knownRollIds.current=new Set();initialHistory.current=true;animationComplete();
 },[campaignId,userId]);
 useEffect(()=>{
  if(!chatEnabled)return;
  let cancelled=false,pending=false;
  const refresh=async()=>{
   if(cancelled||pending||document.visibilityState!=='visible')return;
   pending=true;
   try{
    const messages=await loadChatMessages(campaignId);
    if(cancelled)return;
    const rolls=messages.filter(message=>message.kind==='roll'&&message.roll?.visibility==='public')
     .map(message=>message.roll!).reverse().slice(0,100);
    if(!initialHistory.current&&rolls.some(roll=>!knownRollIds.current.has(roll.id))&&!historyOpenRef.current)
     setUnread(true);
    knownRollIds.current=new Set([...knownRollIds.current,...rolls.map(roll=>roll.id)]);
    initialHistory.current=false;
    setSharedHistory(rolls);
   }catch{ /* Existing local results remain visible if the network is unavailable. */ }
   finally{pending=false;}
  };
  const unsubscribe=subscribeChatRefresh(campaignId,refresh);
  const onVisibility=()=>{if(document.visibilityState==='visible')void refresh();};
  document.addEventListener('visibilitychange',onVisibility);
  return ()=>{cancelled=true;unsubscribe();document.removeEventListener('visibilitychange',onVisibility);};
 },[campaignId,chatEnabled]);
 // Leaving the session mid-animation must not swallow the server write.
 useEffect(()=>()=>animationComplete(),[]);
 // The original session rail opens the existing quick-roll palette instead of
 // creating a second dice state. No shared/session dice are claimed yet.
 useEffect(()=>{
  const open=(event:Event)=>{
   if(!(event instanceof CustomEvent)||event.detail?.campaignId!==campaignId)return;
   setPaletteOpen(true);setHistoryOpen(false);
  };
  window.addEventListener('hollowgate:aruba-open-dice',open);
  return ()=>window.removeEventListener('hollowgate:aruba-open-dice',open);
 },[campaignId]);
 const selected=entries.reduce((sum,entry)=>sum+entry.quantity,0);
 const visibleHistory=(chatEnabled
  ? [...history.filter(roll=>!sharedHistory.some(shared=>shared.id===roll.id)),...sharedHistory]
    .filter(roll=>!hiddenHistoryIds.has(roll.id)).slice(0,100)
  : history.filter(roll=>!hiddenHistoryIds.has(roll.id)))
  .sort((left,right)=>left.createdAt-right.createdAt||left.id.localeCompare(right.id));
 const add=(sides:number)=>{
  setEntries(current=>current.reduce((sum,item)=>sum+item.quantity,0)<MAX_SELECTED?
   addStandardQuickDie(current,sides):current);
 };
 const roll=()=>{
  if(selected===0)return;
  try{
   animationComplete();
   const result=rollDiceFormula({
    identity:{campaignId,rollerId:userId,rollerName},
    request:{items:buildQuickRollItems(entries,[]),formulaName:'',visibility:'public'},
   });
   setAnimatedRoll(result);
   const reveal=()=>{
    setHistory(current=>[result,...current].slice(0,20));
    knownRollIds.current.add(result.id);
    publishArubaRoll(result);
    if(!historyOpen)setUnread(true);
   };
   if(chatEnabled){
    pendingRollPublish.current=()=>{reveal();void saveRollEntry(result);};
    if(!animatedRoll)animationComplete();
   }else reveal();
   setEntries(clearQuickRoll());
   setPaletteOpen(false);
   setError(null);
  }catch(reason){setError(reason instanceof Error?reason.message:'Tiro non riuscito');}
 };
 return <div className="aruba-dice-floating" data-aruba-original-dice-engine>
   {animatedRoll&&<ArubaDice3D key={animatedRoll.id} result={animatedRoll} onComplete={animationComplete}/>}
  <button type="button" className="aruba-dice-history-toggle" aria-label={historyOpen?'Nascondi storico tiri':'Mostra storico tiri'}
   onClick={()=>{setHistoryOpen(current=>!current);setUnread(false);}}>
   {historyOpen?<ArrowDownIcon size={15}/>:<ArrowUpIcon size={15}/>}
   {unread&&!historyOpen&&<span className="aruba-dice-unread" aria-label="Nuovi tiri"/>}
  </button>
  <button type="button" className="aruba-dice-toggle" aria-label="Tiro rapido"
   aria-expanded={paletteOpen} onClick={()=>setPaletteOpen(current=>!current)}><DiceFiveIcon size={25} weight="duotone"/></button>
  {paletteOpen&&<div className="aruba-dice-palette" aria-label="Selezione dadi">
    <div className="aruba-dice-types">
     {SIDES.map(sides=>{
      const entry=entries.find(value=>value.kind==='dice'&&value.sides===sides);
      return <button key={sides} type="button" aria-label={`Aggiungi d${sides}`} onClick={()=>add(sides)}
       disabled={selected>=MAX_SELECTED}>d{sides}{entry&&<small>{entry.quantity}</small>}</button>;
     })}
    </div>
    <div className="aruba-dice-actions">
     <button type="button" className="secondary" onClick={()=>setEntries([])} disabled={!selected}>Pulisci</button>
     <button type="button" onClick={roll} disabled={!selected}>Tira ({selected})</button>
     <button type="button" aria-label="Chiudi selezione dadi" onClick={()=>setPaletteOpen(false)}><XIcon size={16}/></button>
    </div>
    {entries.length>0&&<div className="aruba-dice-selected">
     {entries.filter(entry=>entry.kind==='dice').map(entry=><button type="button" key={entry.sides} onClick={()=>setEntries(current=>decrementQuickDie(current,entry))} aria-label={`Rimuovi un d${entry.sides}`}>d{entry.sides} × {entry.quantity} −</button>)}
    </div>}
  </div>}
  {historyOpen&&<section className="aruba-dice-history" aria-label="Storico tiri locale">
   <div className="aruba-dice-history-head"><strong>Storico tiri</strong><button type="button" onClick={()=>{
    setHiddenHistoryIds(new Set(visibleHistory.map(rollEntry=>rollEntry.id)));setHistory([]);
   }}>Pulisci</button></div>
   <p>Solo in questo browser. La sincronizzazione con i giocatori non è ancora attiva.</p>
   {visibleHistory.length===0?<p>Nessun tiro effettuato.</p>:<ol>{visibleHistory.map(result=>
     <li key={result.id}><span>{result.formulaText} · {result.rollerName}</span><strong>{result.total??'—'}</strong></li>
   )}</ol>}
  </section>}
  {error&&<div className="aruba-dice-error" role="alert">{error}</div>}
 </div>;
}
