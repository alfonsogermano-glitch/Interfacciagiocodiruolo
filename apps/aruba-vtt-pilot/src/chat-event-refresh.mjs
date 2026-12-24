import {subscribeCampaignPresence} from './campaign-presence-stream.mjs';

// Coalesce bursts, but never lose an invalidation received during a GET.
export function subscribeChatRefresh(campaignId,refresh,{privateChat=false,onError=()=>{},
 subscribe=subscribeCampaignPresence}={}){
 let closed=false,pending=false,dirty=false;
 const run=async()=>{
  dirty=true;
  if(pending||closed)return;
  pending=true;
  try{
   do{
    dirty=false;
    try{await refresh();}catch(error){if(!closed)onError(error);}
   }while(dirty&&!closed);
  }finally{pending=false;}
 };
  const unsubscribe=subscribe(campaignId,()=>{},privateChat?
   {onPrivateChatChange:()=>void run()}:{onChatChange:()=>void run()});
  const revealed=event=>{
   if(!privateChat&&event.detail?.campaignId===campaignId)void run();
  };
  if(typeof window!=='undefined')window.addEventListener('hollowgate:dice-roll-revealed',revealed);
  void run();
  return ()=>{closed=true;unsubscribe();
   if(typeof window!=='undefined')window.removeEventListener('hollowgate:dice-roll-revealed',revealed);
  };
}
