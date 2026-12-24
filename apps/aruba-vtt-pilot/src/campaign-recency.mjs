const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_PREFIX='hollowgate.aruba.campaign-recency.v1.';
const MAX_ENTRIES=50;

function key(userId){
 return UUID.test(userId??'')?KEY_PREFIX+userId.toLowerCase():null;
}

function validTimestamp(value){
 if(typeof value!=='string')return null;
 const time=Date.parse(value);
 return Number.isFinite(time)?new Date(time).toISOString():null;
}

/** Per-account local recency. It is presentation state only: the server
 * remains the authority for which campaigns a user may read or open. */
export function readCampaignRecency(storage,userId){
 const storageKey=key(userId);
 if(!storageKey)return {};
 try{
  const raw=storage?.getItem?.(storageKey);
  if(!raw)return {};
  const parsed=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return {};
  const result={};
  for(const [campaignId,value] of Object.entries(parsed)){
   if(!UUID.test(campaignId))continue;
   const timestamp=validTimestamp(value);
   if(timestamp)result[campaignId.toLowerCase()]=timestamp;
  }
  return result;
 }catch{return {};}
}

export function markCampaignOpened(storage,userId,campaignId,now=new Date()){
 const storageKey=key(userId);
 if(!storageKey||!UUID.test(campaignId??''))return readCampaignRecency(storage,userId);
 const timestamp=now instanceof Date?validTimestamp(now.toISOString()):validTimestamp(now);
 const current=readCampaignRecency(storage,userId);
 if(!timestamp)return current;
 current[campaignId.toLowerCase()]=timestamp;
 const next=Object.fromEntries(Object.entries(current)
  .sort(([,a],[,b])=>Date.parse(b)-Date.parse(a))
  .slice(0,MAX_ENTRIES));
 try{storage?.setItem?.(storageKey,JSON.stringify(next));}catch{}
 return next;
}

function defaultStorage(){
 try{return globalThis.localStorage;}catch{return null;}
}

/** Browser-facing wrappers keep the storage detail out of the App shell. */
export function loadCampaignRecency(userId){
 return readCampaignRecency(defaultStorage(),userId);
}

export function rememberCampaignOpened(userId,campaignId,now=new Date()){
 return markCampaignOpened(defaultStorage(),userId,campaignId,now);
}

/** The last campaign the account actually opened wins. Server timestamps are
 * only a fallback for browsers that have no local recency yet. */
export function selectRecentCampaign(campaigns,recency){
 const list=Array.isArray(campaigns)?campaigns:[];
 const local=list.filter(campaign=>validTimestamp(recency?.[campaign.id]));
 if(local.length)return local.sort((a,b)=>Date.parse(recency[b.id])-Date.parse(recency[a.id]))[0];
 const serverOpened=list.filter(campaign=>validTimestamp(campaign.lastOpenedAt));
 if(serverOpened.length)return serverOpened.sort((a,b)=>
  Date.parse(b.lastOpenedAt)-Date.parse(a.lastOpenedAt))[0];
 const fallback=list.filter(campaign=>validTimestamp(campaign.updatedAt)||validTimestamp(campaign.createdAt));
 if(fallback.length)return fallback.sort((a,b)=>
  Date.parse(b.updatedAt??b.createdAt)-Date.parse(a.updatedAt??a.createdAt))[0];
 return list[0]??null;
}
