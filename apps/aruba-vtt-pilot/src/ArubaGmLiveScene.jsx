import {useEffect,useRef,useState} from 'react';
import {createArubaWebRtcSignalingClient} from './ArubaWebRtcSignalingClient.mjs';
import {createVerifiedGmCampaignChannelBinding} from './ArubaVerifiedGmCampaignChannelBinding.mjs';
import {createVerifiedPlayerCampaignChannelBinding} from './ArubaVerifiedPlayerCampaignChannelBinding.mjs';
import {createArubaVerifiedGmMapDispatch} from './ArubaVerifiedGmMapDispatch.mjs';
import {getGmWorkspaceRuntime} from './ArubaGmWorkspaceRuntime.mjs';
import {projectOriginalMapForPlayer} from './ArubaOriginalMapRevisionProjection.mjs';
import {createArubaLiveRetry} from './ArubaLiveConnectionRetry.mjs';
import {isSecretDiceRollEvent} from './ArubaSecretDicePayload.mjs';
import {authorizeHostMapPreview,authorizeVerifiedPlayerMapRequest} from './ArubaVerifiedPlayerMapAuthorization.mjs';

const PERMANENT_LIVE_ERROR=/accesso alla campagna non valido|Credenziali TURN scadute o non valide|Nessun relay TURN disponibile|Invalid TURN|Invalid ICE|Configurazione ICE/;

// Shared non-map traffic is safe to relay without inspecting private map state.
// Map requests remain denied until SessionWorkspace supplies its current-state
// dispatcher; authoritative map output remains denied until projection exists.
const SHARED_EVENTS=new Set(['chat_message','chat_reaction','chat_delete','map_measurement']);
const PREVIEW_EVENTS=new Set(['map_object_drag_preview','map_cone_direction_preview']);
function isMapPreviewEvent(event,payload){
 return PREVIEW_EVENTS.has(event)||
  (event==='map_token_action'&&(payload?.action==='move-preview'||payload?.action==='move-preview-end'));
}
function visibleSceneEvent(campaignId,event,payload){
 if(event!=='active_scene_change'||!payload||typeof payload!=='object'||Array.isArray(payload))return false;
 const scene=payload.activeScene;
 if(scene===null)return true;
 if(!scene||typeof scene!=='object'||Array.isArray(scene)||scene.campaignId!==campaignId)return false;
 try{
  const visible=projectOriginalMapForPlayer(scene);
  return ['mapTokens','mapDrawings','mapPois','mapFog','mapObjectOrder']
   .every(key=>JSON.stringify(scene[key]??[])===JSON.stringify(visible[key]??[]));
 }catch{return false;}
}

/** Explicit membership-scoped opt-in using the verified WSS/WebRTC client. */
export function ArubaGmLiveScene({bootstrap,campaign,active,visible=true,onChannelReady=()=>{},onHostDisconnected=()=>{},onConnectFailed=()=>{}}){
 const session=useRef(null);
 const [state,setState]=useState('idle');
 const [error,setError]=useState('');
  const generation=useRef(0);
  const playerWasConnected=useRef(false);
 const membership=bootstrap.campaignMemberships?.find(member=>member.userId===bootstrap.id&&member.campaignId===campaign.id);
 const expectedRole=campaign.ownerId===bootstrap.id?'gm':'player';
 const authorized=membership?.role===expectedRole;
 const roleLabel=expectedRole==='gm'?'GM':'GIOCATORE';
 useEffect(()=>()=>{
  generation.current++;
  session.current?.close();session.current=null;onChannelReady(false);
 },[campaign.id]);
  function stop(){
   generation.current++;
   playerWasConnected.current=false;
  const previous=session.current;session.current=null;
   previous?.close();onChannelReady(false);setState('idle');setError('');
 }
 function start(){
  if(session.current)return;
  // Never infer a role from the selected route: require the server bootstrap row.
  if(!authorized){setError('Connessione multiplayer non autorizzata');return;}
  const attempt=++generation.current;
   setError('');
   try{
    let binding=null,transport=null,signalingReady=false,open=true;
    const reportError=value=>{if(generation.current===attempt){setError(value instanceof Error?value.message:'Connessione non disponibile');}};
    const isCurrent=()=>open&&generation.current===attempt&&transport!==null&&session.current===transport;
    const retryPolicy=createArubaLiveRetry({connect:()=>connectOnce(),onExhausted:()=>{
     if(!isCurrent())return;
     setState('disconnected');onChannelReady(false);
     if(expectedRole==='player')onConnectFailed();
     reportError(new Error(expectedRole==='player'
      ?`Nessuna sessione del GM nella campagna «${campaign.name}». Verifica che il GM abbia avviato la sessione nella stessa campagna, poi riprova.`
      :'Connessione alla sessione non riuscita. Verifica la rete e riprova.'));
    }});
    function closeTransport(){open=false;retryPolicy.cancel();client.disconnect();binding?.close();binding=null;}
    function connectOnce(){
     if(!isCurrent())return;
     signalingReady=false;setState('connecting');
     void client.connectWithTurn(window.fetch.bind(window)).catch(error=>{
      if(!isCurrent())return;
      if(error instanceof Error&&PERMANENT_LIVE_ERROR.test(error.message)){
       transport.close();if(session.current===transport)session.current=null;
       onChannelReady(false);setState('idle');reportError(error);
       if(expectedRole==='player')onConnectFailed();return;
      }
      retryPolicy.schedule();
     });
    }
    const client=createArubaWebRtcSignalingClient({campaignId:campaign.id,
     role:expectedRole==='gm'?'host':'player',origin:window.location.origin,
     WebSocketCtor:window.WebSocket,PeerConnectionCtor:window.RTCPeerConnection,
      onState:event=>{if(open&&generation.current===attempt){setState(event.state);
       if(event.state==='ready'){signalingReady=true;retryPolicy.reset();setError('');}
       if(expectedRole==='player'&&event.state==='peer-connected')playerWasConnected.current=true;
       if(['disconnected','connection-error'].includes(event.state)||(expectedRole==='player'&&['peer-left','peer-failed'].includes(event.state)))onChannelReady(false);
       if(expectedRole==='player'&&playerWasConnected.current&&
        ['peer-left','peer-failed','disconnected'].includes(event.state)){
        retryPolicy.cancel();
        playerWasConnected.current=false;
        onHostDisconnected();
        return;
       }
       if(event.state==='disconnected'){
        if(expectedRole==='player'&&signalingReady){
         // The room was joined and then closed before WebRTC attached: the GM left.
         retryPolicy.cancel();playerWasConnected.current=false;onHostDisconnected();
        }else retryPolicy.schedule();
       }
      }},onError:reportError,
     onVerifiedPeer:proof=>binding?.onVerifiedPeer(proof),
     onPeerRevoked:proof=>{binding?.onPeerRevoked(proof);onChannelReady(expectedRole==='gm'&&binding?.attachedCount>0);},
     onDataChannel:({peerId,channel})=>{
      if(generation.current!==attempt){channel.close();return;}
      if(expectedRole==='gm'){
       if(!binding?.attachChannel(peerId,channel)){channel.close();return;}onChannelReady(true);retryPolicy.reset();
       const current=getGmWorkspaceRuntime(campaign.id)?.getCurrentMapContext();
       if(current?.state)try{
        const projected=projectOriginalMapForPlayer(current.state);
        binding.publishHostEvent('active_scene_change',{activeScene:{...current.state,...projected}});
       }catch(error){reportError(error);}
       return;
      }
      if(binding){channel.close();return;}
      try{binding=createVerifiedPlayerCampaignChannelBinding({campaignId:campaign.id,
       userId:bootstrap.id,ownerId:campaign.ownerId,channel,onError:reportError,onClosed:()=>onChannelReady(false)});}
      catch(error){channel.close();reportError(error);}
      if(binding){retryPolicy.reset();onChannelReady(true);}
     },
    });
    if(expectedRole==='gm'){
     let workspace=null,dispatcher=null;
     const mapDispatcher=()=>{
      const current=getGmWorkspaceRuntime(campaign.id);
      if(current===workspace)return dispatcher;
      dispatcher?.close();workspace=current;
      dispatcher=current?createArubaVerifiedGmMapDispatch({campaignId:campaign.id,gmUserId:bootstrap.id,
       getCurrentMapContext:current.getCurrentMapContext,
       isVerifiedMember:({userId})=>binding?.hasAttachedUser(userId)===true,
       onTokenAction:current.onTokenAction,onPoiAction:current.onPoiAction,onLayerAction:current.onLayerAction,
       onHistoryAction:current.onHistoryAction,
       onError:reportError}):null;
      return dispatcher;
     };
     const currentMapContext=()=>getGmWorkspaceRuntime(campaign.id)?.getCurrentMapContext()??null;
     const authorizePlayerPreview=(userId,event,payload)=>{
      if(!isMapPreviewEvent(event,payload)||binding?.hasAttachedUser(userId)!==true)return null;
      const current=currentMapContext();
      if(!current||typeof current.chapterId!=='string'||!current.state)return null;
      try{
       return authorizeVerifiedPlayerMapRequest({
        authenticatedUserId:userId,gmUserId:bootstrap.id,
        campaignId:campaign.id,verifiedCampaignId:campaign.id,
        chapterId:current.chapterId,state:current.state,event,payload,
       });
      }catch{return null;}
     };
     binding=createVerifiedGmCampaignChannelBinding({
     campaignId:campaign.id,gmUserId:bootstrap.id,onError:reportError,
     authorizePlayerEvent:args=>isSecretDiceRollEvent(campaign.id,args)||SHARED_EVENTS.has(args.event)||
      (isMapPreviewEvent(args.event,args.payload)
       ?authorizePlayerPreview(args.userId,args.event,args.payload)!==null
       :mapDispatcher()?.authorizePlayerEvent(args)===true),
     authorizeHostEvent:({event,payload})=>{
      if(SHARED_EVENTS.has(event)||visibleSceneEvent(campaign.id,event,payload))return true;
      if(!isMapPreviewEvent(event,payload))return false;
      const current=currentMapContext();
      if(!current||typeof current.chapterId!=='string'||!current.state)return false;
      try{
       return authorizeHostMapPreview({campaignId:campaign.id,chapterId:current.chapterId,
        state:current.state,event,payload})!==null;
      }catch{return false;}
     },
     receivePlayerEvent:(message,runtime)=>{
      if(message.event==='dice_roll'||SHARED_EVENTS.has(message.event)){
       const delivered=runtime.receive(message.event,message.payload);
       if(message.event==='map_measurement')try{binding?.publishHostEvent(message.event,message.payload);}catch(error){reportError(error);}
       return delivered;
      }
      if(isMapPreviewEvent(message.event,message.payload)){
       const command=authorizePlayerPreview(message.fromUserId,message.event,message.payload);
       if(!command)return false;
       const {event:ignored,...normalized}=command;
       const delivered=runtime.receive(message.event,normalized);
       try{binding?.publishHostEvent(message.event,normalized);}catch(error){reportError(error);}
       return delivered;
      }
      return mapDispatcher()?.receiveFromPlayer(message)===true;
     },
    });
    }
    transport={close(){closeTransport();}};
    session.current=transport;setState('connecting');
    connectOnce();
   }catch(e){if(generation.current===attempt){setError(e instanceof Error?e.message:'Connessione non disponibile');setState('idle');}}
 }
 useEffect(()=>{
  if(active===true)start();
  if(active===false)stop();
 },[active,campaign.id]);
  if(!visible)return null;
  return <section className="selected-campaign" aria-label={`Sessione multiplayer ${roleLabel}`}>
   <div className="overline">CONNESSIONE MULTIPLAYER · {roleLabel}</div>
   <p className="muted">Campagna «{campaign.name}» · Canale multiplayer autorizzato. Le azioni mappa restano bloccate finché il workspace originale non è collegato.</p>
  <p role="status">Stato: {state}</p>
  {error&&<p className="error" role="alert">{error}</p>}
   {active===undefined&&(session.current?<button type="button" onClick={stop}>Chiudi connessione</button>:
     <button type="button" onClick={start}>Apri connessione {roleLabel.toLowerCase()}</button>)}
 </section>;
}
