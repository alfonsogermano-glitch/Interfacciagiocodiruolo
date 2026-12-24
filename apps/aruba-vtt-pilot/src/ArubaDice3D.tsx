import {useEffect,useRef,useState} from 'react';
import type {RollResult} from '../../../src/app/components/session/dice/diceTypes';
import type {Dice3DRenderer} from '../../../src/app/components/session/dice/dice3dTypes';

/** Presentation only: animate an already computed roll, never roll again or
 * contact a legacy service. onComplete runs after the animation settles (or
 * immediately when 3D is unavailable), so callers can publish the result. */
export function ArubaDice3D({result,onComplete}:{result:RollResult;onComplete?:()=>void}){
 const container=useRef<HTMLDivElement>(null);
 const [message,setMessage]=useState<string|null>(null);
 const [phase,setPhase]=useState<'initializing'|'playing'|'complete'|'error'>('initializing');
 const completed=useRef(false);
 const onCompleteRef=useRef(onComplete);onCompleteRef.current=onComplete;
 useEffect(()=>{
  completed.current=false;
  const finish=()=>{
   if(completed.current)return;
   completed.current=true;onCompleteRef.current?.();
  };
  const controller=new AbortController();
  let renderer:Dice3DRenderer|undefined;
  let clearTimer:ReturnType<typeof setTimeout>|undefined;
  let stage:'import'|'init'|'play'='import';
  void (async()=>{
   try{
    const {HollowgateDice3DRenderer}=await import('../../../src/app/components/session/dice/dice3dRenderer');
    if(controller.signal.aborted||!container.current)return;
    stage='init';
    renderer=new HollowgateDice3DRenderer();
    await renderer.init(container.current);
    if(controller.signal.aborted){renderer.dispose();return;}
    stage='play';
    setPhase('playing');
    await renderer.play(result,controller.signal);
    if(!controller.signal.aborted){
     setPhase('complete');finish();clearTimer=setTimeout(()=>renderer?.clear(),2500);
    }
   }catch(error){
    if(!controller.signal.aborted){
     // Keep the real cause observable: the generic UI text alone was not
     // enough to distinguish WebGL loss from a deadline or a chunk failure.
     console.error(`[Dice3D] ${stage} non riuscito:`,error);
     renderer?.dispose();setPhase('error');
     if(document.visibilityState==='visible'){
      setMessage(error instanceof Error&&/non si è fermato entro/.test(error.message)?
       'Il lancio 3D ha superato il tempo limite. Il risultato è nello storico.':
       stage==='import'?
        'Animazione 3D non caricata in questa finestra. Il risultato è nello storico.':
        'Contesto 3D non disponibile in questa finestra. Il risultato è nello storico.');
     }
     finish();
    }
   }
  })();
  return ()=>{controller.abort();clearTimeout(clearTimer);renderer?.dispose();};
 },[result]);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 return <>
   <div data-dice-3d-overlay data-dice-3d-state={phase} aria-hidden="true"
    style={{position:'fixed',inset:0,zIndex:1050,pointerEvents:'none'}}>
    <div ref={container} style={{width:'100%',height:'100%'}}/>
   </div>
   {message&&<p role="status" className="aruba-dice-error">{message}</p>}
 </>;
}
