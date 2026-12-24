import {isActiveScenePublication} from '../../../src/types/activeScene.ts';

export function acceptsSceneBroadcast(campaignId,value){
 return value===null||(
  typeof campaignId==='string'&&
  isActiveScenePublication(value)&&
  value.campaignId===campaignId
 );
}

export function canApplyLoadedScene({alive,scope,campaignId,receivedAtLoad,receivedNow}){
 return alive&&scope===campaignId&&receivedAtLoad===receivedNow;
}
