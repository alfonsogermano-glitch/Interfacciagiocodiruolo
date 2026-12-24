// Silent player-side room check. Mirrors the original 2s session polling
// without fetching TURN credentials until the GM's host room exists.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function probeArubaHostRoom(campaignId,{WebSocketCtor=globalThis.WebSocket,origin=globalThis.location?.origin,timeoutMs=3000}={}){
 return new Promise(resolve=>{
  if(!UUID.test(campaignId)||typeof WebSocketCtor!=='function'||typeof origin!=='string'||!origin.startsWith('https://'))
   return resolve(false);
  let settled=false,timer=null,socket=null;
  const finish=value=>{
   if(settled)return;
   settled=true;
   if(timer!==null)clearTimeout(timer);
   try{socket?.close();}catch{}
   resolve(value);
  };
  try{
   const url=new URL('/vtt/signaling',origin);
   url.protocol='wss:';
   url.searchParams.set('campaignId',campaignId);
   url.searchParams.set('role','player');
   socket=new WebSocketCtor(url.toString());
   socket.onmessage=event=>{
    try{
     const message=JSON.parse(event.data);
     if(message?.type==='ready'&&message.role==='player')finish(true);
    }catch{}
   };
   socket.onerror=()=>{};
   socket.onclose=()=>finish(false);
   timer=setTimeout(()=>finish(false),timeoutMs);
  }catch{finish(false);}
 });
}
export const ARUBA_PLAYER_ROOM_POLL_MS=2500;
