import React,{createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {Toaster,toast} from 'sonner';
import {SlideOverPanel} from '../../../src/app/components/session/SlideOverPanel';
import {SessionDicePanel} from '../../../src/app/components/session/dice/SessionDicePanel';
import {DiceRollHistoryDrawer} from '../../../src/app/components/session/dice/DiceRollHistoryDrawer';
import {cryptoDiceRng,rollDiceFormula} from '../../../src/app/components/session/dice/diceEngine';
import {attachDiceAppearanceSnapshots} from '../../../src/app/components/session/dice/diceAppearance';
import type {DiceRollRequest,RollResult} from '../../../src/app/components/session/dice/diceTypes';
import {useDiceAppearance} from './ArubaDiceAppearanceContext';
import {ArubaDice3D} from './ArubaDice3D';
import {publishArubaRoll,registerArubaChatReroll} from './ArubaChatDiceSession';
import {announceDiceStart,loadChatMessages,loadDiceStarts,saveRollEntry} from './ArubaChatService';
import {subscribeChatRefresh} from './chat-event-refresh.mjs';
import {useArubaDiceScope} from './ArubaDiceScope';
import {DiceCapabilitiesProvider} from '../../../src/app/components/session/dice/DiceCapabilitiesContext';
import {holdDiceRoll,releaseDiceRoll} from './dice-roll-reveal.mjs';
import {selectFreshDiceStarts} from './dice-start-selection.mjs';
import {useCampaignChannel} from './ArubaSessionCampaignChannel';
import {isSecretDiceRollPayload} from './ArubaSecretDicePayload.mjs';

type Identity={id:string;displayName:string};
type Campaign={id:string;ownerId:string;name:string;ruleset:string};
const Scope=createContext<{user:Identity;campaign:Campaign}|null>(null);
type Session={
 rolls:RollResult[];submitLocalRoll:(request:DiceRollRequest)=>RollResult;
 reroll:(id:string)=>RollResult|null;rerollResult:(result:RollResult)=>RollResult|null;
 clearLocalHistory:()=>void;removeRoll:(id:string)=>void;
 historyOpen:boolean;historyUnread:boolean;openHistory:()=>void;closeHistory:()=>void;
 animationsEnabled:boolean;setAnimationsEnabled:(enabled:boolean)=>void;
 setAnimationContainer:(_node:HTMLElement|null)=>void;
};
const SessionContext=createContext<Session|null>(null);
export function useAuth(){const scope=useContext(Scope);return {user:scope?.user??null,session:null};}
export function useCampaign(){const scope=useContext(Scope);return {activeCampaign:scope?.campaign??null,activeCampaignId:scope?.campaign.id??null};}
export function useDiceSession(){const session=useContext(SessionContext);if(!session)throw Error('Contesto dadi Aruba mancante');return session;}
export const useOptionalDiceSession=()=>useContext(SessionContext);
export function Dice3DOverlay(){return null;}
export function ArubaDiceTools({user,campaign,chatEnabled,enabled,children}:{
 user:Identity;campaign:Campaign|null;chatEnabled:boolean;enabled:boolean;children:ReactNode;
}){
 if(!enabled||!campaign)return <>{children}</>;
 return <ArubaDiceToolsProvider key={campaign.id+':'+user.id}
  user={user} campaign={campaign} chatEnabled={chatEnabled}>{children}</ArubaDiceToolsProvider>;
}
export const ArubaSessionDiceBoundary=ArubaDiceTools;
export function ArubaDiceToolsProvider({user,campaign,chatEnabled,children}:{
 user:Identity;campaign:Campaign;chatEnabled:boolean;children:ReactNode;
}){
 const [rolls,setRolls]=useState<RollResult[]>([]);
 const [sharedRolls,setSharedRolls]=useState<RollResult[]>([]);
 const [hiddenRollIds,setHiddenRollIds]=useState<Set<string>>(()=>new Set());
 const verifiedScope=useArubaDiceScope();
 const libraryEnabled=!!(verifiedScope?.enabled&&verifiedScope.userId===user.id&&verifiedScope.campaignId===campaign.id);
 const [historyOpen,setHistoryOpen]=useState(false),[historyUnread,setUnread]=useState(false);
 const [animationsEnabled,setAnimationsEnabled]=useState(true);
 const [animation,setAnimation]=useState<RollResult|null>(null);
 const pendingRollPublish=useRef<{id:string;publish:()=>void}|null>(null);
 // The mounted original quick-roll widget reads historyUnread from this
 // context, so every newly observed public roll must raise it.
 const knownSharedRollIds=useRef<Set<string>>(new Set());
 const knownStartIds=useRef<Set<string>>(new Set());
 const remoteAnimationId=useRef<string|null>(null);
 const initialShared=useRef(true);
 const historyOpenRef=useRef(historyOpen);historyOpenRef.current=historyOpen;
 const animationsRef=useRef(animationsEnabled);animationsRef.current=animationsEnabled;
 // Secret player rolls travel only over the verified campaign DataChannel to
 // the GM, matching the original private GM topic without server persistence.
 const campaignChannel=useCampaignChannel(campaign.id,{onBroadcast:{
  dice_roll:message=>{
   if(campaign.ownerId!==user.id)return;
   const result=message?.payload;
   if(!isSecretDiceRollPayload(result,campaign.id,result?.rollerId)||result.rollerId===user.id)return;
   setRolls(current=>current.some(roll=>roll.id===result.id)?current:[result,...current].slice(0,100));
   if(!historyOpenRef.current)setUnread(true);
   if(animationsRef.current)setAnimation(result);
  },
 }});
 const animationComplete=(id?:string)=>{
  const pending=pendingRollPublish.current;
  if(id&&pending?.id!==id)return;
  pendingRollPublish.current=null;
  pending?.publish();
 };
 const {styles}=useDiceAppearance();
 useEffect(()=>{
  if(!chatEnabled)return;
  let cancelled=false,pending=false;
  const refresh=async()=>{
   if(cancelled||pending||document.visibilityState!=='visible')return;
   pending=true;
   try{
    // Read starts first: a fast sender may already have committed the result
    // by the time the recipient begins the GET. Hold its card before reading
    // the timeline; the server result must not cancel a fresh animation.
    const starts=await loadDiceStarts(campaign.id);
    if(cancelled)return;
    // Initial hydration seeds the IDs without replay; later notifications
    // animate only starts from the last four seconds, once per browser.
    const fresh=selectFreshDiceStarts(starts,knownStartIds.current,user.id,{initial:initialShared.current});
    if(!initialShared.current&&animationsRef.current&&fresh.length&&!pendingRollPublish.current){
     const next=fresh.at(-1)!;
     if(remoteAnimationId.current)releaseDiceRoll(campaign.id,remoteAnimationId.current);
     holdDiceRoll(campaign.id,next.id);
     remoteAnimationId.current=next.id;
     setAnimation(next.roll);
    }
    const messages=await loadChatMessages(campaign.id);
    if(cancelled)return;
    const shared=messages.filter(message=>message.kind==='roll'&&message.roll?.visibility==='public')
     .map(message=>message.roll!).slice(-100);
    const incoming=shared.filter(roll=>!knownSharedRollIds.current.has(roll.id));
    if(!initialShared.current&&incoming.length){
     if(!historyOpenRef.current)setUnread(true);
    }
    for(const roll of shared)knownSharedRollIds.current.add(roll.id);
    initialShared.current=false;
    setSharedRolls(shared);
   }catch{ /* Keep previously authorized results during temporary network loss. */ }
   finally{pending=false;}
  };
  const unsubscribe=subscribeChatRefresh(campaign.id,refresh);
  const visible=()=>{if(document.visibilityState==='visible')void refresh();};
  document.addEventListener('visibilitychange',visible);
  return ()=>{cancelled=true;unsubscribe();document.removeEventListener('visibilitychange',visible);};
 },[campaign.id,chatEnabled]);
 const visibleRolls=[...rolls.filter(roll=>roll.visibility!=='public'||!sharedRolls.some(shared=>shared.id===roll.id)),...sharedRolls]
  .filter(roll=>!hiddenRollIds.has(roll.id))
  .sort((left,right)=>left.createdAt-right.createdAt||left.id.localeCompare(right.id)).slice(-100);
 const submitLocalRoll=(request:DiceRollRequest)=>{
  // A previous roll must still reach the server if a new animation replaces it.
  animationComplete();
  if(remoteAnimationId.current){
   releaseDiceRoll(campaign.id,remoteAnimationId.current);
   remoteAnimationId.current=null;
  }
  const identity={campaignId:campaign.id,rollerId:user.id,rollerName:user.displayName};
  const result=attachDiceAppearanceSnapshots(rollDiceFormula({identity,request}),styles);
  if(animationsEnabled)setAnimation(result);
  const reveal=()=>{
   setRolls(current=>[result,...current].slice(0,100));
   publishArubaRoll(result);
   knownSharedRollIds.current.add(result.id);
   if(!historyOpen)setUnread(true);
  };
  // A player's secret roll is delivered only to the GM over the verified live
  // channel; the GM's own secret rolls remain local. Public results enter
  // chat/history only after the 3D animation settles.
  if(result.visibility==='secret'&&campaign.ownerId!==user.id){
   reveal();
   void campaignChannel.send('dice_roll',result as unknown as Record<string,unknown>).then(sent=>{
    if(!sent)toast.error('Tiro segreto registrato localmente, ma non inviato al Game Master.');
   }).catch(()=>toast.error('Tiro segreto registrato localmente, ma non inviato al Game Master.'));
   return result;
  }
  if(chatEnabled&&result.visibility==='public'){
   // The authorized start notification precedes the animation; the actual
   // chat result is still written only after it has settled on this screen.
   const announced=announceDiceStart(result).catch(error=>{
    console.warn('[Dice3D] avvio condiviso non disponibile:',error);
   });
   pendingRollPublish.current={id:result.id,publish:()=>{
    reveal();
    const endedWhileHidden=document.visibilityState==='hidden';
    // When the roller hides the tab immediately, allow the committed start
    // event to reach the other screens before the chat-result invalidation.
    // This is a short transport grace, not the old eight-second animation wait.
    void announced.then(()=>endedWhileHidden
     ?new Promise<void>(resolve=>window.setTimeout(resolve,300)):undefined)
     .then(()=>saveRollEntry(result))
     .catch(()=>toast.error('Tiro calcolato; invio alla chat non riuscito.'));
   }};
   if(!animationsEnabled)animationComplete();
  }else reveal();
  return result;
 };
 const rerollResult=(previous:RollResult)=>{
  if(previous.campaignId!==campaign.id||previous.rollerId!==user.id||previous.origin==='modifier')return null;
  return submitLocalRoll({items:previous.sourceItems,formulaName:previous.formulaName,
   formulaId:previous.formulaId,formulaIconName:previous.formulaIconName,visibility:previous.visibility});
 };
 useEffect(()=>{
  registerArubaChatReroll(rerollResult);
  return ()=>registerArubaChatReroll(null);
 });
 // A background tab cannot advance its WebGL physics reliably. End only the
 // sender's presentation when it is hidden: the roll is already computed and
 // authorized observers hold its chat card until their own 3D dice settle.
 useEffect(()=>{
  const hidden=()=>{
   if(document.visibilityState!=='hidden'||!pendingRollPublish.current)return;
   animationComplete();
   setAnimation(null);
  };
  document.addEventListener('visibilitychange',hidden);
  return ()=>document.removeEventListener('visibilitychange',hidden);
 },[]);
 // Leaving the session mid-animation must not swallow the server write.
 useEffect(()=>()=>{
  animationComplete();
  if(remoteAnimationId.current)releaseDiceRoll(campaign.id,remoteAnimationId.current);
 },[]);
 return <DiceCapabilitiesProvider value={{library:libraryEnabled,faceImages:libraryEnabled&&verifiedScope?.faceImagesEnabled===true}}>
  <Scope.Provider value={{user,campaign}}><SessionContext.Provider value={{
  rolls:visibleRolls,submitLocalRoll,rerollResult,reroll:id=>{const r=visibleRolls.find(r=>r.id===id);return r?rerollResult(r):null;},
  removeRoll:id=>{setHiddenRollIds(current=>new Set([...current,id]));setRolls(current=>current.filter(r=>r.id!==id));},
  clearLocalHistory:()=>{setHiddenRollIds(current=>new Set([...current,...visibleRolls.map(roll=>roll.id)]));setRolls([]);},
  historyOpen,historyUnread,openHistory:()=>{setHistoryOpen(true);setUnread(false);},
  closeHistory:()=>setHistoryOpen(false),animationsEnabled,
  setAnimationsEnabled:enabled=>{setAnimationsEnabled(enabled);if(!enabled){
   setAnimation(null);animationComplete();
   if(remoteAnimationId.current){releaseDiceRoll(campaign.id,remoteAnimationId.current);remoteAnimationId.current=null;}
  }},
  setAnimationContainer:()=>{},
 }}>
  {children}
  {animation&&animationsEnabled&&<ArubaDice3D key={animation.id} result={animation} onComplete={()=>{
   if(remoteAnimationId.current===animation.id){
    releaseDiceRoll(campaign.id,animation.id);remoteAnimationId.current=null;
   }
   animationComplete(animation.id);
  }}/>}
  <Toaster theme="dark"/>
 </SessionContext.Provider></Scope.Provider></DiceCapabilitiesProvider>;
}
export function ArubaOriginalDiceFloating(){return <DiceRollHistoryDrawer/>;}
export function ArubaOriginalDicePanel({onClose,enabled}:{onClose:()=>void;enabled:boolean}){
 return <section aria-label="Libreria dadi della campagna">
  <SlideOverPanel isOpen onClose={onClose} rightOffset="5rem" widthClassName="max-w-none"
   panelWidth={Math.max(320,Math.min(1024,window.innerWidth-180))}>
   <p className="muted" role="status">I tiri segreti dei giocatori vengono recapitati solo al GM nella sessione live; i tiri segreti del GM restano locali.</p>
   {enabled?<SessionDicePanel/>:<p role="status">La libreria formule non è autorizzata. Il tiro rapido resta disponibile.</p>}
  </SlideOverPanel>
 </section>;
}
