import {useEffect,useState} from 'react';
import type {CampaignChatParticipant} from './ArubaPrivateChatService';
import {subscribeCampaignPresence} from './campaign-presence-stream.mjs';
import {Tooltip,TooltipContent,TooltipTrigger} from '../../../src/app/components/ui/tooltip';

// Server-authorized stream supplies presence. Roster entries never imply online.
export function useCampaignOnline(campaignId:string,enabled:boolean){
 const [snapshot,setSnapshot]=useState<{campaignId:string;participants:CampaignChatParticipant[]}>({campaignId:'',participants:[]});
 useEffect(()=>{
  setSnapshot({campaignId,participants:[]});
  if(!campaignId||!enabled)return;
   return subscribeCampaignPresence(campaignId,participants=>setSnapshot({campaignId,participants}));
 },[campaignId,enabled]);
 return new Set((enabled&&snapshot.campaignId===campaignId?snapshot.participants:[])
  .filter(person=>person.isOnline===true).map(person=>person.id));
}

export function CampaignOnlineIndicator({online}:{online:boolean}){
 const label=online?'Dentro la campagna':'Offline';
 return <Tooltip><TooltipTrigger asChild>
  <span role="status" aria-label={label} tabIndex={0}
   className={`h-2.5 w-2.5 shrink-0 rounded-full border border-black/30 ${online?'bg-emerald-400':'bg-slate-500'}`}/>
 </TooltipTrigger><TooltipContent>{label}</TooltipContent></Tooltip>;
}
