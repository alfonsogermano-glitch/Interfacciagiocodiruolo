const CHANNEL='hollowgate_campaign_changed';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A dedicated PostgreSQL LISTEN connection receives committed invalidations
// across API workers. Only campaign IDs travel here; clients re-read through
// the normal authenticated GET routes.
export function createCampaignChangeBus({connect,retryMs=3000,channel=CHANNEL}){
 if(typeof connect!=='function')throw TypeError('PostgreSQL connection required');
 if(![CHANNEL,'hollowgate_catalog_changed','hollowgate_chat_changed','hollowgate_private_chat_changed','hollowgate_notification_changed'].includes(channel))throw TypeError('Invalid event channel');
 const subscribers=new Map();
 let active=true,client=null,retry=null,connecting=false,ready=false;
 const publish=campaignId=>{
  if(!UUID.test(campaignId??''))return;
  for(const listener of subscribers.get(campaignId)??[])listener();
 };
 const disconnect=()=>{
  if(!client)return;
  const previous=client;client=null;ready=false;
  previous.removeAllListeners?.('notification');
  previous.removeAllListeners?.('error');
  previous.removeAllListeners?.('end');
   // Never return a LISTEN session (or a failed connection) to the query pool.
   previous.release?.(true);
 };
 const schedule=()=>{
  if(!active||retry!==null)return;
  retry=setTimeout(()=>{retry=null;void start();},retryMs);
  retry.unref?.();
 };
 async function start(){
  if(!active||connecting||ready)return;
  connecting=true;
  try{
   const next=await connect();
   if(!active){next.release?.();return;}
   client=next;
   next.on('notification',message=>{
     if(message.channel===channel)publish(message.payload);
   });
   next.on('error',()=>{disconnect();schedule();});
   next.on('end',()=>{disconnect();schedule();});
   await next.query(`LISTEN ${channel}`);
   if(!active){disconnect();return;}
   ready=true;
   for(const group of subscribers.values())for(const listener of group)listener();
  }catch{disconnect();schedule();}
  finally{connecting=false;}
 }
 void start();
 return {
  subscribe(campaignId,listener){
   if(!UUID.test(campaignId??'')||typeof listener!=='function')throw TypeError('Invalid campaign listener');
   let group=subscribers.get(campaignId);
   if(!group){group=new Set();subscribers.set(campaignId,group);}
   group.add(listener);
   if(ready)listener();
   return ()=>{group.delete(listener);if(!group.size)subscribers.delete(campaignId);};
  },
  close(){
   active=false;
   if(retry!==null)clearTimeout(retry);
   disconnect();
   subscribers.clear();
  },
 };
}
