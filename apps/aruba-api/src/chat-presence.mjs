// Ephemeral presence, never a roster count. One process, no persisted byte/DB writes.
// A user is active for 30s after an authorized chat-directory request.
export function createChatPresence({now=Date.now,ttl=30000,limit=10000}={}){
 const seen=new Map();
 return {
  observe(campaignId,userId,authorizedIds){
   const time=now();
   for(const [key,value] of seen)if(time-value.at>=ttl)seen.delete(key);
   const allowed=new Set(authorizedIds);
   if(allowed.has(userId)){
    const key=campaignId+':'+userId;
    if(!seen.has(key)&&seen.size>=limit)seen.delete(seen.keys().next().value);
    seen.set(key,{campaignId,userId,at:time});
   }
   return new Set([...seen.values()].filter(value=>value.campaignId===campaignId&&allowed.has(value.userId)).map(value=>value.userId));
  },
 };
}
