import {useEffect} from 'react';
import {loadPrivateChatParticipants} from './ArubaPrivateChatService';

// Lives with the campaign session, not the Chat panel: opening Dadi or Note
// must not make an otherwise connected participant disappear.
export function ArubaChatHeartbeat({campaignId,enabled}:{campaignId:string;enabled:boolean}){
 useEffect(()=>{
  if(!enabled||!campaignId)return;
  let pending=false,closed=false;
  const beat=async()=>{
   if(pending||closed)return;
   pending=true;
   try{await loadPrivateChatParticipants(campaignId);}catch{/* No fabricated online state on failure. */}
   finally{pending=false;}
  };
  void beat();
  const timer=window.setInterval(()=>void beat(),10000);
  return()=>{closed=true;window.clearInterval(timer);};
 },[campaignId,enabled]);
 return null;
}
