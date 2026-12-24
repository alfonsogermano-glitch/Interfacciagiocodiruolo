import {useEffect} from 'react';
import {subscribeCampaignPresence} from './campaign-presence-stream.mjs';

// Lives with the campaign session, not the Chat panel: opening Dadi or Note
// must not make an otherwise connected participant disappear.
export function ArubaChatHeartbeat({campaignId,enabled}:{campaignId:string;enabled:boolean}){
 useEffect(()=>{
  if(!enabled||!campaignId)return;
   return subscribeCampaignPresence(campaignId,()=>{});
 },[campaignId,enabled]);
 return null;
}
