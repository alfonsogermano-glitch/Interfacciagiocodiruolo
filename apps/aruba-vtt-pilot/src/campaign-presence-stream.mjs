async function loadSnapshot(campaignId,watchOnly){
 const response=await fetch(`/vtt/campaigns/${encodeURIComponent(campaignId)}/chat/participants${watchOnly?'?watch=1':''}`,{
  credentials:'same-origin',cache:'no-store',redirect:'error',
 });
 if(!response.ok)throw Error('Presence unavailable');
 const data=await response.json();
 if(!Array.isArray(data.participants))throw Error('Invalid presence');
 return data.participants;
}

// One EventSource per campaign per browser tab, shared by the home, roster,
// campaign list and heartbeat. Reconnects use EventSource's native retry.
const channels=new Map();
export function subscribeCampaignPresence(campaignId,listener,{
 EventSourceImpl=globalThis.EventSource,fetchSnapshot=loadSnapshot,
 setIntervalImpl=setInterval,clearIntervalImpl=clearInterval,
 onChange=null,
 onChatChange=null,onPrivateChatChange=null,
}={},watchOnly=false){
 if(typeof campaignId!=='string'||typeof listener!=='function')throw Error('Invalid presence subscription');
 const key=campaignId+(watchOnly?':watch':'');
 let channel=channels.get(key);
 if(!channel){
  channel={listeners:new Set(),changeListeners:new Set(),chatListeners:new Set(),privateListeners:new Set(),source:null,fallback:null,generation:0,last:null,closed:false};
  channels.set(key,channel);
  const publish=people=>{channel.last=people;for(const observer of channel.listeners)observer(people);};
  const recover=async()=>{
   const generation=channel.generation;
   try{
    const people=await fetchSnapshot(campaignId,watchOnly);
    if(channel.generation===generation){
     publish(people);
     // Recovery-only HTTP fallback also resyncs messages/history when SSE
     // is unavailable. Healthy streams never run this timer.
     for(const callback of channel.chatListeners)callback();
     for(const callback of channel.privateListeners)callback();
    }
   }catch{if(channel.generation===generation)publish([]);}
  };
  const startFallback=()=>{
   if(channel.fallback!==null)return;
   void recover();
   channel.fallback=setIntervalImpl(()=>void recover(),15000);
  };
  if(typeof EventSourceImpl==='function'){
   try{
    const source=new EventSourceImpl(`/vtt/campaigns/${encodeURIComponent(campaignId)}/chat/presence-stream${watchOnly?'?watch=1':''}`);
    channel.source=source;
    source.addEventListener('open',()=>{
     if(channel.closed)return;
     for(const callback of channel.changeListeners)callback();
     for(const callback of channel.chatListeners)callback();
     for(const callback of channel.privateListeners)callback();
    });
    source.addEventListener('presence',event=>{
     if(channel.closed)return;
     let people;
     try{people=JSON.parse(event.data).participants;}catch{return;}
     if(!Array.isArray(people))return;
     channel.generation++;
     if(channel.fallback!==null){clearIntervalImpl(channel.fallback);channel.fallback=null;}
     publish(people);
    });
    source.addEventListener('campaign-changed',()=>{
     if(channel.closed)return;
     for(const callback of channel.changeListeners)callback();
    });
    source.addEventListener('chat-changed',()=>{
     if(!channel.closed)for(const callback of channel.chatListeners)callback();
    });
    source.addEventListener('private-chat-changed',()=>{
     if(!channel.closed)for(const callback of channel.privateListeners)callback();
    });
    source.onerror=()=>{if(channel.closed)return;channel.generation++;publish([]);startFallback();};
   }catch{startFallback();}
  }else startFallback();
 }
 channel.listeners.add(listener);
 if(typeof onChange==='function')channel.changeListeners.add(onChange);
 if(typeof onChatChange==='function')channel.chatListeners.add(onChatChange);
 if(typeof onPrivateChatChange==='function')channel.privateListeners.add(onPrivateChatChange);
 if(channel.last!==null)listener(channel.last);
 return ()=>{
  channel.listeners.delete(listener);
  if(typeof onChange==='function')channel.changeListeners.delete(onChange);
  if(typeof onChatChange==='function')channel.chatListeners.delete(onChatChange);
  if(typeof onPrivateChatChange==='function')channel.privateListeners.delete(onPrivateChatChange);
  if(channel.listeners.size)return;
  channel.closed=true;
  channel.generation++;
  channel.source?.close();
  if(channel.fallback!==null)clearIntervalImpl(channel.fallback);
  channels.delete(key);
 };
}
