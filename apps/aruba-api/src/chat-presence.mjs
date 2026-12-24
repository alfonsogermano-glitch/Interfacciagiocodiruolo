// Ephemeral presence, never a roster count. One process, no persisted byte/DB writes.
// A user is active for 30s after an authorized chat-directory request.
export function createChatPresence({now=Date.now,ttl=30000,limit=10000,maxStreams=1000}={}){
  const seen=new Map();
  const connected=new Map();
  const listeners=new Map();
  let streamCount=0;
  const key=(campaignId,userId)=>campaignId+':'+userId;
  const notify=campaignId=>{
   for(const listener of listeners.get(campaignId)??[])listener();
  };
  const online=(campaignId,allowed)=>{
   const time=now();
   for(const [id,value] of seen)if(time-value.at>=ttl)seen.delete(id);
   return new Set([...seen.values(),...connected.values()]
    .filter(value=>value.campaignId===campaignId&&allowed.has(value.userId))
    .map(value=>value.userId));
  };
  return {
   snapshot(campaignId,authorizedIds){
    return online(campaignId,new Set(authorizedIds));
   },
   observe(campaignId,userId,authorizedIds){
    const allowed=new Set(authorizedIds);
    if(allowed.has(userId)){
     const id=key(campaignId,userId),wasOnline=online(campaignId,allowed).has(userId);
     if(!seen.has(id)&&seen.size>=limit)seen.delete(seen.keys().next().value);
     seen.set(id,{campaignId,userId,at:now()});
     if(!wasOnline)notify(campaignId);
    }
    return online(campaignId,allowed);
   },
   connect(campaignId,userId){
    if(streamCount>=maxStreams)throw Error('Presence stream capacity reached');
    const id=key(campaignId,userId);
    const value=connected.get(id)??{campaignId,userId,count:0};
    value.count++;streamCount++;connected.set(id,value);notify(campaignId);
    let closed=false;
    return ()=>{
     if(closed)return;
     closed=true;value.count--;streamCount--;
     if(!value.count){connected.delete(id);seen.delete(id);notify(campaignId);}
    };
   },
   subscribe(campaignId,listener){
    let group=listeners.get(campaignId);
    if(!group){group=new Set();listeners.set(campaignId,group);}
    group.add(listener);
    return ()=>{group.delete(listener);if(!group.size)listeners.delete(campaignId);};
   },
  };
}
