import {useEffect,useRef,useState} from 'react';
import {CampaignChatPanel} from '../../../src/app/components/session/CampaignChatPanel';
import {SlideOverPanel} from '../../../src/app/components/session/SlideOverPanel';
import type {Campaign} from '../../../src/app/campaigns/campaignTypes';
import {CampaignScopeOverride} from './ArubaCampaignScopeContext';
import {ArubaTopBarQaIdentity,type TopBarQaUser} from './ArubaOriginalTopBarAdapter';
import {setArubaChatCampaign} from './ArubaChatService';

// Match the original SessionRightSidebar chat panel: 480px default,
// user-resizable between 320px and the viewport space left of the rails,
// persisted under the same local storage key.
const CHAT_PANEL_STORAGE_KEY='hollowgate.chat.panel-width';
const CHAT_PANEL_DEFAULT_WIDTH=480;
const CHAT_PANEL_MIN_WIDTH=320;
function clampChatPanelWidth(width:number,viewportWidth:number){
 const maxWidth=Math.max(0,viewportWidth-100-80-16);
 const minWidth=Math.min(CHAT_PANEL_MIN_WIDTH,maxWidth);
 return Math.min(Math.max(width,minWidth),maxWidth);
}
function readStoredChatPanelWidth(){
 if(typeof window==='undefined')return CHAT_PANEL_DEFAULT_WIDTH;
 try{
  const stored=window.localStorage.getItem(CHAT_PANEL_STORAGE_KEY);
  const parsed=stored===null?CHAT_PANEL_DEFAULT_WIDTH:Number(stored);
  const candidate=Number.isFinite(parsed)?parsed:CHAT_PANEL_DEFAULT_WIDTH;
  return clampChatPanelWidth(candidate,window.innerWidth);
 }catch{return clampChatPanelWidth(CHAT_PANEL_DEFAULT_WIDTH,window.innerWidth);}
}

export function ArubaSessionChatPanel({campaign,user,onClose}:{campaign:Campaign;user:TopBarQaUser;onClose:()=>void}){
 const [panelWidth,setPanelWidth]=useState(readStoredChatPanelWidth);
 const [resizing,setResizing]=useState(false);
 const resize=useRef<{pointerId:number;startX:number;startWidth:number}|null>(null);
 useEffect(()=>setArubaChatCampaign(campaign.id),[campaign.id]);
 useEffect(()=>{
  const clamp=()=>setPanelWidth(width=>clampChatPanelWidth(width,window.innerWidth));
  window.addEventListener('resize',clamp);
  return()=>window.removeEventListener('resize',clamp);
 },[]);
 useEffect(()=>{
  try{window.localStorage.setItem(CHAT_PANEL_STORAGE_KEY,String(Math.round(panelWidth)));}catch{/* local storage unavailable */}
 },[panelWidth]);
 const handleProps={
  role:'separator' as const,tabIndex:0,'aria-orientation':'vertical' as const,
  'aria-label':'Ridimensiona finestra chat','aria-valuemin':CHAT_PANEL_MIN_WIDTH,
  'aria-valuenow':Math.round(panelWidth),
  onPointerDown:(event:React.PointerEvent<HTMLDivElement>)=>{
   if(event.button!==0)return;
   event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);
   resize.current={pointerId:event.pointerId,startX:event.clientX,startWidth:panelWidth};
   setResizing(true);
  },
  onPointerMove:(event:React.PointerEvent<HTMLDivElement>)=>{
   const state=resize.current;if(!state||state.pointerId!==event.pointerId)return;
   setPanelWidth(clampChatPanelWidth(state.startWidth+state.startX-event.clientX,window.innerWidth));
  },
  onPointerUp:(event:React.PointerEvent<HTMLDivElement>)=>{
   if(resize.current?.pointerId!==event.pointerId)return;
   resize.current=null;setResizing(false);
  },
  onPointerCancel:()=>{resize.current=null;setResizing(false);},
  onLostPointerCapture:()=>{resize.current=null;setResizing(false);},
  onKeyDown:(event:React.KeyboardEvent<HTMLDivElement>)=>{
   if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
   event.preventDefault();const delta=event.key==='ArrowRight'?16:-16;
   setPanelWidth(width=>clampChatPanelWidth(width-delta,window.innerWidth));
  },
 };
 const handle=<div className="aruba-session-panel-resize" data-chat-panel-resizer="true"
  style={{left:-4,width:9,background:resizing?'var(--dash-accent)':undefined}} {...handleProps}/>;
 return <SlideOverPanel isOpen onClose={onClose} widthClassName="max-w-none"
  panelWidth={panelWidth} leftResizeHandle={handle}>
  <ArubaTopBarQaIdentity user={user}><CampaignScopeOverride campaign={campaign}>
   <CampaignChatPanel incomingMessage={null} onPrivateConversationChange={()=>{}}/>
  </CampaignScopeOverride></ArubaTopBarQaIdentity>
 </SlideOverPanel>;
}
