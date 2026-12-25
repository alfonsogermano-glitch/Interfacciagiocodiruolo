/**
 * Opt-in GM-side authorization of original player map requests.
 * The actor identity MUST come from verified Aruba signaling, never the
 * payload. This returns a sanitized request, not a state mutation, and
 * must be called inside the trusted GM event handler on current map state.
 *
 * This subset also rejects requests for hidden map objects even where the
 * original UI assumes that hidden object IDs will never reach a player.
 * This policy mirrors the original player handlers for toolbar/PDI/history,
 * controlled token actions and ephemeral previews while rejecting hidden
 * references and spoofed actors.
 */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const point=x=>object(x)&&Number.isFinite(x.x)&&Number.isFinite(x.y);
const allowedMove=new Set(['forward','backward','front','back']);
const tokenFields=new Set(['name','showLabel','labelColor','conditions','light','vision']);
const poiFields=new Set(['iconName','color','size','rotation','label',
 'labelVisible','noteId','noteVisibleToPlayers','light','vision']);
const mapFamilies={token:'mapTokens',poi:'mapPois',drawing:'mapDrawings'};
const tokenVisualKeys=new Set(['entityKind','entityId','name','portraitImageUrl',
 'tokenColor','tokenBackgroundColor','tokenBorderStyle','tokenBorderThickness',
 'tokenBorderVisible','tokenBorderLabel','hiddenFromPlayers','ownerProfileId']);
const tokenBorderStyles=new Set(['circle-filled','octagon','hexagon','hexagon-pointed',
 'starburst','decagon','scalloped','square']);
const tokenBorderThicknesses=new Set(['thin','medium','thick']);
function clone(value){
 try{return JSON.parse(JSON.stringify(value));}catch{return null;}
}
function strictIds(ids){
 return Array.isArray(ids)&&ids.length>0&&ids.every(id=>typeof id==='string'&&id.length>0)&&new Set(ids).size===ids.length;
}
function validateCommon({authenticatedUserId,gmUserId,verifiedCampaignId,campaignId,chapterId,state,payload}){
 return uuid.test(authenticatedUserId)&&uuid.test(gmUserId)&&
  authenticatedUserId!==gmUserId&&verifiedCampaignId===campaignId&&
  uuid.test(campaignId)&&typeof chapterId==='string'&&!!chapterId&&
  object(state)&&object(payload)&&payload.chapterId===chapterId&&
  Array.isArray(state.mapTokens)&&Array.isArray(state.mapPois)&&
  Array.isArray(state.mapDrawings);
}
function currentObject(state,family,id){
 const list=state[mapFamilies[family]];
 return list.find(item=>item?.id===id);
}
const mobile=item=>!!item&&item.locked!==true&&item.pinned!==true;
const controlled=(item,actor)=>mobile(item)&&item.createdByProfileId===actor;
function pickAllowed(input,keys){
 if(!object(input)||Object.keys(input).length===0)return null;
 if(Object.keys(input).some(k=>!keys.has(k)))return null;
 const copy=clone(input);
 return object(copy)?copy:null;
}
const safeText=(value,max)=>value===undefined||value===null||
 (typeof value==='string'&&value.length<=max&&!/[\x00-\x1f\x7f]/.test(value));
function normalizePlayerTokenVisual(value,actor){
 if(!object(value)||Object.keys(value).some(key=>!tokenVisualKeys.has(key)))return null;
 if(value.entityKind!=='pg'||!uuid.test(value.entityId??'')||
    typeof value.name!=='string'||!value.name.trim()||value.name.trim().length>200||
    /[\x00-\x1f\x7f]/.test(value.name))return null;
 if(value.ownerProfileId!==undefined&&value.ownerProfileId!==null&&value.ownerProfileId!==actor)return null;
 if(value.hiddenFromPlayers!==undefined&&value.hiddenFromPlayers!==false)return null;
 if(value.portraitImageUrl!==undefined&&value.portraitImageUrl!==null&&
    !(typeof value.portraitImageUrl==='string'&&value.portraitImageUrl.length<=2048&&
      value.portraitImageUrl.startsWith('/vtt/')))return null;
 for(const key of ['tokenColor','tokenBackgroundColor','tokenBorderLabel'])
  if(!safeText(value[key],120))return null;
 if(value.tokenBorderStyle!==undefined&&value.tokenBorderStyle!==null&&
    !tokenBorderStyles.has(value.tokenBorderStyle))return null;
 if(value.tokenBorderThickness!==undefined&&value.tokenBorderThickness!==null&&
    !tokenBorderThicknesses.has(value.tokenBorderThickness))return null;
 if(value.tokenBorderVisible!==undefined&&value.tokenBorderVisible!==null&&
    typeof value.tokenBorderVisible!=='boolean')return null;
 const visual={entityKind:'pg',entityId:value.entityId,
  name:value.name.trim(),hiddenFromPlayers:false,ownerProfileId:actor};
 for(const key of ['portraitImageUrl','tokenColor','tokenBackgroundColor',
  'tokenBorderStyle','tokenBorderThickness','tokenBorderVisible','tokenBorderLabel'])
  if(value[key]!==undefined&&value[key]!==null)visual[key]=value[key];
 return visual;
}
function parseConeKey(key){
 if(typeof key!=='string'||key.length>300)return null;
 for(const [family,prefix] of [['token','token:'],['poi','poi:']]){
  if(!key.startsWith(prefix))continue;
  for(const sourceType of ['light','vision']){
   const suffix=':'+sourceType;
   if(!key.endsWith(suffix))continue;
   const id=key.slice(prefix.length,key.length-suffix.length);
   return id?{family,id,sourceType}:null;
  }
  return null;
 }
 return null;
}
const visibleToken=token=>!!token&&token.visible!==false;
const visiblePoi=poi=>!!poi&&poi.visibleToPlayers!==false;
/**
 * Return normalized {event,actorProfileId,chapterId,...} or null.
 * GM identity is deliberately not accepted here: original player requests
 * must never be able to request authoritative scene publication.
 */
export function authorizeVerifiedPlayerMapRequest({
 authenticatedUserId,gmUserId,verifiedCampaignId,campaignId,
 chapterId,state,event,payload,
}={}){
 if(!validateCommon({authenticatedUserId,gmUserId,verifiedCampaignId,campaignId,chapterId,state,payload}))
  return null;
 // Ignore but never trust the profile identity supplied by peer data.
 if(payload.actorProfileId!==undefined&&payload.actorProfileId!==authenticatedUserId)
  return null;
 const base={event,actorProfileId:authenticatedUserId,chapterId};
 if(event==='map_token_action'){
  if(payload.action==='create'){
   const visual=normalizePlayerTokenVisual(payload.visual,authenticatedUserId);
   if(!visual||!point(payload.position)||
      Math.abs(payload.position.x)>1e6||Math.abs(payload.position.y)>1e6||
      typeof payload.size!=='number'||!Number.isFinite(payload.size)||
      payload.size<8||payload.size>4096)return null;
   return {...base,action:'create',visual,
    position:{x:payload.position.x,y:payload.position.y},size:payload.size};
  }
  if(payload.action==='move-preview'||payload.action==='move-preview-end'){
   if(payload.action==='move-preview-end'){
    if(!strictIds(payload.tokenIds))return null;
    if(!payload.tokenIds.every(id=>{const token=currentObject(state,'token',id);
      return mobile(token)&&token.visible!==false;}))return null;
    return {...base,action:'move-preview-end',tokenIds:[...payload.tokenIds]};
   }
   if(!object(payload.positions))return null;
   const entries=Object.entries(payload.positions);
   if(entries.length===0||entries.length>128)return null;
   const positions={};
   for(const [id,value] of entries){
    const token=currentObject(state,'token',id);
    if(!point(value)||!mobile(token)||token.visible===false)return null;
    positions[id]={x:value.x,y:value.y};
   }
   return {...base,action:'move-preview',positions};
  }
  if(payload.action==='magnet-enabled'){
   const token=currentObject(state,'token',payload.tokenId);
   if(typeof payload.tokenId!=='string'||!controlled(token,authenticatedUserId)||
      token.visible===false||typeof payload.enabled!=='boolean')return null;
   return {...base,action:'magnet-enabled',tokenId:payload.tokenId,enabled:payload.enabled};
  }
  if(payload.action==='magnet-unlink'){
   const token=currentObject(state,'token',payload.tokenId);
   if(typeof payload.tokenId!=='string'||!controlled(token,authenticatedUserId)||
      token.visible===false)return null;
   return {...base,action:'magnet-unlink',tokenId:payload.tokenId};
  }
  if(payload.action==='magnet-link'){
   const token=currentObject(state,'token',payload.tokenId);
   const other=currentObject(state,'token',payload.otherTokenId);
   if(typeof payload.tokenId!=='string'||typeof payload.otherTokenId!=='string'||
      payload.tokenId===payload.otherTokenId||
      !controlled(token,authenticatedUserId)||!controlled(other,authenticatedUserId)||
      token.visible===false||other.visible===false||
      token.magnetEnabled!==true||other.magnetEnabled!==true)return null;
   return {...base,action:'magnet-link',tokenId:payload.tokenId,
    otherTokenId:payload.otherTokenId};
  }
  if(payload.action==='move'&&object(payload.positions)){
   const entries=Object.entries(payload.positions);
   if(entries.length===0||entries.length>128)return null;
   const positions={};
   for(const [id,value] of entries){
    const token=currentObject(state,'token',id);
    if(!point(value)||!mobile(token)||token.visible===false)return null;
    positions[id]={x:value.x,y:value.y};
   }
   return {...base,action:'move',positions};
  }
  if(!strictIds(payload.tokenIds))return null;
  if(!payload.tokenIds.every(id=>{const token=currentObject(state,'token',id);
    return controlled(token,authenticatedUserId)&&token.visible!==false;}))
   return null;
  if(payload.action==='transform'&&object(payload.updates)){
   const ids=Object.keys(payload.updates);
   if(ids.length!==payload.tokenIds.length||!ids.every(id=>payload.tokenIds.includes(id)))
    return null;
   const updates={};
   for(const id of ids){
    const update=payload.updates[id];
    if(!object(update)||!point(update)||!Number.isFinite(update.size)||
      !Number.isFinite(update.rotation)||update.size<=0)return null;
    updates[id]={x:update.x,y:update.y,size:update.size,rotation:update.rotation};
   }
   return {...base,action:'transform',tokenIds:[...payload.tokenIds],updates};
  }
  if(payload.action==='update'){
   const update=pickAllowed(payload.update,tokenFields);
   return update?{...base,action:'update',tokenIds:[...payload.tokenIds],update}:null;
  }
  if(payload.action==='layer'&&allowedMove.has(payload.move))
   return {...base,action:'layer',tokenIds:[...payload.tokenIds],move:payload.move};
  if(payload.action==='delete')
   return {...base,action:'delete',tokenIds:[...payload.tokenIds]};
  if(payload.action==='magnet-group'&&payload.tokenIds.length>1)
   return {...base,action:'magnet-group',tokenIds:[...payload.tokenIds]};
  return null;
 }
 if(event==='map_poi_action'){
  if(payload.action==='create'){
   if(!point(payload.position)||
      Math.abs(payload.position.x)>1e6||Math.abs(payload.position.y)>1e6)return null;
   return {...base,action:'create',position:{x:payload.position.x,y:payload.position.y}};
  }
  if(payload.action==='paste'){
   const source=currentObject(state,'poi',payload.sourceId);
   if(typeof payload.sourceId!=='string'||!controlled(source,authenticatedUserId)||
      source.visibleToPlayers===false||!point(payload.position)||
      Math.abs(payload.position.x)>1e6||Math.abs(payload.position.y)>1e6)return null;
   return {...base,action:'paste',sourceId:payload.sourceId,
    position:{x:payload.position.x,y:payload.position.y}};
  }
  const poi=currentObject(state,'poi',payload.poiId);
  if(typeof payload.poiId!=='string'||!poi)return null;
  if(payload.action==='move'&&mobile(poi)&&poi.visibleToPlayers!==false&&point(payload.position))
   return {...base,action:'move',poiId:payload.poiId,
    position:{x:payload.position.x,y:payload.position.y}};
  if(payload.action==='update'&&controlled(poi,authenticatedUserId)&&poi.visibleToPlayers!==false){
   const update=pickAllowed(payload.update,poiFields);
   return update?{...base,action:'update',poiId:payload.poiId,update}:null;
  }
  if(payload.action==='duplicate'&&controlled(poi,authenticatedUserId)&&poi.visibleToPlayers!==false)
   return {...base,action:'duplicate',poiId:payload.poiId};
  if(payload.action==='delete'&&controlled(poi,authenticatedUserId)&&poi.visibleToPlayers!==false)
   return {...base,action:'delete',poiId:payload.poiId};
  return null;
 }
 if(event==='map_object_drag_preview'){
  if(payload.family!=='poi'&&payload.family!=='drawing')return null;
  if(payload.finished!==undefined&&typeof payload.finished!=='boolean')return null;
  if(!object(payload.positions))return null;
  const entries=Object.entries(payload.positions);
  if(entries.length===0||entries.length>128)return null;
  const positions={};
  for(const [id,value] of entries){
   if(!point(value)||Math.abs(value.x)>1e6||Math.abs(value.y)>1e6)return null;
   const item=currentObject(state,payload.family,id);
   if(payload.family==='poi'){
    if(!visiblePoi(item)||!mobile(item))return null;
   }else if(!item||item.pinned===true||item.locked===true||item.visible===false)return null;
   positions[id]={x:value.x,y:value.y};
  }
  return {...base,family:payload.family,positions,finished:payload.finished===true};
 }
 if(event==='map_cone_direction_preview'){
  if(typeof payload.key!=='string'||payload.key.length>300||
     typeof payload.direction!=='number'||!Number.isFinite(payload.direction)||
     (payload.finished!==undefined&&typeof payload.finished!=='boolean'))return null;
  const source=parseConeKey(payload.key);
  if(!source)return null;
  const item=currentObject(state,source.family,source.id);
  if(!item||!controlled(item,authenticatedUserId))return null;
  if(source.family==='token'&&item.visible===false)return null;
  if(source.family==='poi'&&item.visibleToPlayers===false)return null;
  const emitter=item[source.sourceType];
  if(!object(emitter)||emitter.enabled!==true||!(Number(emitter.radius)>0))return null;
  return {...base,key:payload.key,direction:payload.direction,finished:payload.finished===true};
 }
 if(event==='map_history_action'){
  if((payload.action==='undo'||payload.action==='redo') && payload.chapterId===chapterId)
   return {...base,action:payload.action};
  return null;
 }
 if(event==='map_object_layer_action'){
  if(!Array.isArray(payload.refs)||payload.refs.length===0||
   payload.refs.length>128||!allowedMove.has(payload.move))return null;
  const ids=new Set();
  for(const ref of payload.refs){
   if(!object(ref)||!Object.hasOwn(mapFamilies,ref.family)||
    typeof ref.id!=='string'||!ref.id)return null;
   const key=ref.family+'\\u0000'+ref.id;
   if(ids.has(key))return null;
   ids.add(key);
   const item=currentObject(state,ref.family,ref.id);
   if(!controlled(item,authenticatedUserId)||
    (ref.family==='poi'?item.visibleToPlayers===false:item.visible===false))return null;
  }
  return {...base,refs:payload.refs.map(({family,id})=>({family,id})),move:payload.move};
 }
 return null;
}

/** Host-side relay policy for ephemeral previews, both GM-originated and
 * player previews already normalized by the player policy. Hidden objects
 * are never exposed through preview events. */
export function authorizeHostMapPreview({campaignId,chapterId,state,event,payload}={}){
 if(!uuid.test(campaignId??'')||typeof chapterId!=='string'||!chapterId||
    !object(state)||!object(payload)||payload.chapterId!==chapterId||
    !uuid.test(payload.actorProfileId??'')||
    !Array.isArray(state.mapTokens)||!Array.isArray(state.mapPois)||
    !Array.isArray(state.mapDrawings))return null;
 const actorProfileId=payload.actorProfileId;
 if(event==='map_token_action'){
  if(payload.action==='move-preview'){
   if(!object(payload.positions))return null;
   const entries=Object.entries(payload.positions);
   if(entries.length===0||entries.length>128)return null;
   const positions={};
   for(const [id,value] of entries){
    const token=currentObject(state,'token',id);
    if(!point(value)||!visibleToken(token))return null;
    positions[id]={x:value.x,y:value.y};
   }
   return {chapterId,actorProfileId,action:'move-preview',positions};
  }
  if(payload.action==='move-preview-end'){
   if(!strictIds(payload.tokenIds))return null;
   if(!payload.tokenIds.every(id=>visibleToken(currentObject(state,'token',id))))return null;
   return {chapterId,actorProfileId,action:'move-preview-end',
    tokenIds:[...payload.tokenIds]};
  }
  return null;
 }
 if(event==='map_object_drag_preview'){
  if(payload.family!=='poi'&&payload.family!=='drawing')return null;
  if(payload.finished!==undefined&&typeof payload.finished!=='boolean')return null;
  if(!object(payload.positions))return null;
  const entries=Object.entries(payload.positions);
  if(entries.length===0||entries.length>128)return null;
  const positions={};
  for(const [id,value] of entries){
   if(!point(value)||Math.abs(value.x)>1e6||Math.abs(value.y)>1e6)return null;
   const item=currentObject(state,payload.family,id);
   if(payload.family==='poi'){if(!visiblePoi(item))return null;}
   else if(!item||item.visible===false)return null;
   positions[id]={x:value.x,y:value.y};
  }
  return {chapterId,actorProfileId,family:payload.family,positions,
   finished:payload.finished===true};
 }
 if(event==='map_cone_direction_preview'){
  if(typeof payload.key!=='string'||payload.key.length>300||
     typeof payload.direction!=='number'||!Number.isFinite(payload.direction)||
     (payload.finished!==undefined&&typeof payload.finished!=='boolean'))return null;
  const source=parseConeKey(payload.key);
  if(!source)return null;
  const item=currentObject(state,source.family,source.id);
  if(!item)return null;
  if(source.family==='token'&&item.visible===false)return null;
  if(source.family==='poi'&&item.visibleToPlayers===false)return null;
  const emitter=item[source.sourceType];
  if(!object(emitter)||emitter.enabled!==true||!(Number(emitter.radius)>0))return null;
  return {chapterId,actorProfileId,key:payload.key,direction:payload.direction,
   finished:payload.finished===true};
 }
 return null;
}
