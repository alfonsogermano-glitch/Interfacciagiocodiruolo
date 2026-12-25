// Local draft builders for the original PNG/Monster manager create flow.
// No browser storage: a draft exists only in React state until confirmed.
export function createArubaNpcDraft(campaignId,ruleset,ownerId){
 return {
  id:crypto.randomUUID(),campaignId,ruleset:ruleset??null,environmentId:null,chapterId:null,
  name:'',role:'',description:'',personality:'',secrets:'',location:'',
  portraitImageUrl:'',mapLocationId:null,customLocationName:'',
  tratti:[],trattiPersonalizzati:[],azioniSpeciali:[],azioniSpecialiPersonalizzate:[],
  freschezza:null,maxFreschezza:null,caselleFrischezzaCruciali:[],
  attacco:'',difesa:'',puntoDebole:'',...(ownerId?{ownerProfileId:ownerId}:{}),
 };
}
export function createArubaMonsterDraft(campaignId,ruleset,ownerId){
 const now=new Date().toISOString();
 return {
  id:crypto.randomUUID(),campaignId,ruleset:ruleset??null,...(ownerId?{ownerProfileId:ownerId}:{}),
  createdAt:now,updatedAt:now,baseMonsterId:null,chapterId:null,environmentId:null,
  mapLocationId:null,customLocationName:'',name:'',description:'',
  portraitImageUrl:'',coverImageUrl:'',portraitCrop:{x:0,y:0,scale:1},
  portraitFrameAssetId:null,portraitFrameRotationDegrees:0,portraitFrameOffsetX:0,
  portraitFrameOffsetY:0,portraitFrameScaleX:1,portraitFrameScaleY:1,portraitRotationDegrees:0,
  coverImageScale:1,coverCrop:{x:0,y:0,scale:1},coverRotationDegrees:0,frameRotation:0,
  frameRotationDegrees:0,coverFrameOffsetX:0,coverFrameOffsetY:0,coverFrameScaleX:1,
  coverFrameScaleY:1,coverFrameAssetId:null,freschezza:null,maxFreschezza:null,audacia:0,
  caselleFreschezzaCritiche:[],caselleFrischezzaCruciali:[],attacco:'',difesa:'',tiroFollia:null,
  traitIds:[],customTraits:[],specialActionIds:[],customSpecialActions:[],puntoDebole:'',notes:'',isCustom:true,
 };
}
export function applyArubaMonsterBase(draft,base){
 if(!base)return draft;
 return {
  ...draft,baseMonsterId:base.id,name:draft.name?.trim()||base.name,
  description:base.description??'',portraitImageUrl:base.portraitImageUrl??'',
  coverImageUrl:base.coverImageUrl??'',freschezza:0,maxFreschezza:base.freschezza??null,
  audacia:0,caselleFreschezzaCritiche:base.caselleFrischezzaCruciali??[],
  caselleFrischezzaCruciali:base.caselleFrischezzaCruciali??[],
  attacco:base.attacco??'',difesa:base.difesa??'',tiroFollia:base.tiroFollia??null,
  traitIds:base.traitIds??[],specialActionIds:base.specialActionIds??[],
  puntoDebole:base.puntoDebole??'',
 };
}
export function sortArubaNarrativeItems(items,mode){
 const copy=[...items];
 const name=item=>String(item.name??item.title??'');
 if(mode==='name')copy.sort((a,b)=>name(a).localeCompare(name(b),'it',{sensitivity:'base'}));
 else if(mode==='name-desc')copy.sort((a,b)=>name(b).localeCompare(name(a),'it',{sensitivity:'base'}));
 else if(mode==='oldest')copy.sort((a,b)=>new Date(a.createdAt??0).getTime()-new Date(b.createdAt??0).getTime());
 else if(mode==='updated')copy.sort((a,b)=>new Date(b.updatedAt??b.createdAt??0).getTime()-new Date(a.updatedAt??a.createdAt??0).getTime());
 else copy.sort((a,b)=>new Date(b.createdAt??0).getTime()-new Date(a.createdAt??0).getTime());
 return copy;
}
