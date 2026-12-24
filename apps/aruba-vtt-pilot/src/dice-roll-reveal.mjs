// A start event may arrive before the committed chat result. While that
// client's 3D animation runs, hide only its matching roll card locally.
// The server remains authoritative; this never edits or delays server rows.
const held=new Map();
export function holdDiceRoll(campaignId,id){
 let ids=held.get(campaignId);
 if(!ids){ids=new Set();held.set(campaignId,ids);}
 ids.add(id);
}
export function releaseDiceRoll(campaignId,id){
 const ids=held.get(campaignId);
 if(!ids?.delete(id))return;
 if(ids.size===0)held.delete(campaignId);
 if(typeof window!=='undefined')
  window.dispatchEvent(new CustomEvent('hollowgate:dice-roll-revealed',{detail:{campaignId}}));
}
export function visibleChatMessages(campaignId,messages){
 const ids=held.get(campaignId);
 return ids?.size?messages.filter(message=>message.kind!=='roll'||!ids.has(message.id)):messages;
}
