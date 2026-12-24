/**
 * Bounded retry for verified live-session signaling.
 *
 * A player can click "Entra nella sessione" while the GM's signaling room is
 * still being created (or a previous host socket is still closing). The
 * gateway correctly denies that early upgrade; without a bounded retry the
 * client would remain in "disconnected" until a manual session toggle.
 * Every attempt still performs the full server-verified upgrade and fetches
 * fresh TURN credentials, so retrying never weakens authorization.
 */
export const LIVE_RETRY_DELAYS=Object.freeze([300,600,1000,1500,2000,2500,3000,4000]);

export function createArubaLiveRetry({delays=LIVE_RETRY_DELAYS,connect,onExhausted}={}){
 if(!Array.isArray(delays)||delays.length===0||
  delays.some(delay=>!Number.isSafeInteger(delay)||delay<0)||
  typeof connect!=='function'||typeof onExhausted!=='function')
  throw new TypeError('Bounded live retry policy required');
 let timer=null,index=0,closed=false;
 const clear=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
 return Object.freeze({
  reset(){if(closed)return;clear();index=0;},
  schedule(){
   if(closed||timer!==null)return false;
   if(index>=delays.length){onExhausted();return false;}
   const delay=delays[index++];
   timer=setTimeout(()=>{timer=null;if(!closed)connect();},delay);
   return true;
  },
  cancel(){if(closed)return;closed=true;clear();},
  get pending(){return timer!==null;},
 });
}
