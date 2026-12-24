import {useEffect,useRef,useState} from 'react';
import {SlideOverPanel} from '../../../src/app/components/session/SlideOverPanel';
import {ArubaAssignedCharacterPanel} from './ArubaAssignedCharacterPanel';
import {clampSheetsPanel,clampSheetsSidebar,readSheetsWidth,SHEETS_PANEL_KEY,SHEETS_SIDEBAR_KEY} from './session-sheets-layout.mjs';

/** Same session shell geometry/preferences as the GM, with player-only data. */
export function ArubaPlayerSessionSheetsPanel({campaignId,userId,onClose,portraitsEnabled,visualAssetsEnabled,claimsEnabled}:{
  campaignId:string;userId:string;onClose:()=>void;portraitsEnabled:boolean;visualAssetsEnabled:boolean;claimsEnabled:boolean;
}){
 const [panelWidth,setPanelWidth]=useState(()=>clampSheetsPanel(
  readSheetsWidth(()=>window.localStorage,SHEETS_PANEL_KEY,1024),window.innerWidth));
 const [sidebarWidth,setSidebarWidth]=useState(()=>clampSheetsSidebar(
  readSheetsWidth(()=>window.localStorage,SHEETS_SIDEBAR_KEY,256),panelWidth));
 const resize=useRef<{target:'panel'|'sidebar';x:number;width:number}|null>(null);
 useEffect(()=>{
  const handle=()=>setPanelWidth(width=>clampSheetsPanel(width,window.innerWidth));
  window.addEventListener('resize',handle);
  return()=>window.removeEventListener('resize',handle);
 },[]);
 useEffect(()=>{
  setSidebarWidth(width=>clampSheetsSidebar(width,panelWidth));
  try{window.localStorage.setItem(SHEETS_PANEL_KEY,String(panelWidth));}catch{}
 },[panelWidth]);
 useEffect(()=>{
  try{window.localStorage.setItem(SHEETS_SIDEBAR_KEY,String(sidebarWidth));}catch{}
 },[sidebarWidth]);
 const resizeHandle=(target:'panel'|'sidebar')=>({
  role:'separator',tabIndex:0,'aria-orientation':'vertical' as const,
  'aria-label':target==='panel'?'Larghezza pannello Schede':'Larghezza elenco schede',
  'aria-valuenow':Math.round(target==='panel'?panelWidth:sidebarWidth),
  onPointerDown:(event:React.PointerEvent<HTMLDivElement>)=>{
   if(event.button!==0)return;
   event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);
   resize.current={target,x:event.clientX,width:target==='panel'?panelWidth:sidebarWidth};
  },
  onPointerMove:(event:React.PointerEvent<HTMLDivElement>)=>{
   const state=resize.current;if(!state||state.target!==target)return;
   if(target==='panel')setPanelWidth(clampSheetsPanel(state.width+state.x-event.clientX,window.innerWidth));
   else setSidebarWidth(clampSheetsSidebar(state.width+event.clientX-state.x,panelWidth));
  },
  onPointerUp:()=>{resize.current=null;},onPointerCancel:()=>{resize.current=null;},
  onLostPointerCapture:()=>{resize.current=null;},
  onKeyDown:(event:React.KeyboardEvent<HTMLDivElement>)=>{
   if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
   event.preventDefault();const delta=event.key==='ArrowRight'?16:-16;
   if(target==='panel')setPanelWidth(width=>clampSheetsPanel(width-delta,window.innerWidth));
   else setSidebarWidth(width=>clampSheetsSidebar(width+delta,panelWidth));
  },
 });
 return <section className="aruba-session-characters-host" aria-label="Schede della sessione">
  <SlideOverPanel isOpen onClose={onClose} rightOffset="5rem" widthClassName="max-w-none"
   panelWidth={panelWidth} leftResizeHandle={<div className="aruba-session-panel-resize" {...resizeHandle('panel')}/>}>
    <ArubaAssignedCharacterPanel fixedCampaignId={campaignId} userId={userId} portraitsEnabled={portraitsEnabled}
    visualAssetsEnabled={visualAssetsEnabled} claimsEnabled={claimsEnabled} sidebarWidth={sidebarWidth}
    sidebarResizeHandle={<div className="aruba-session-sidebar-resize"
     style={{left:sidebarWidth-4}} {...resizeHandle('sidebar')}/>}/>
  </SlideOverPanel>
 </section>;
}
