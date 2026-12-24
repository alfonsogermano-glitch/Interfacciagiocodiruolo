// Invalidate mounted views only after a server-confirmed mutation.
// Events carry no note content and never grant access: listeners reread the API.
const CHANGED='hollowgate:campaign-notes-changed';
export function notifyCampaignNotesChanged(campaignId){
 window.dispatchEvent(new CustomEvent(CHANGED,{detail:{campaignId}}));
}
export function subscribeCampaignNotesChanged(campaignId,refresh){
 const listener=event=>{
  if(event.detail?.campaignId===campaignId)void refresh();
 };
 window.addEventListener(CHANGED,listener);
 return()=>window.removeEventListener(CHANGED,listener);
}
