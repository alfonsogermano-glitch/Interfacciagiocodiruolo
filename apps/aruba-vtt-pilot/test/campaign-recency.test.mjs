import assert from 'node:assert/strict';
import test from 'node:test';
import {readCampaignRecency,markCampaignOpened,selectRecentCampaign} from '../src/campaign-recency.mjs';

const id=n=>'e9600000-0000-4000-8000-'+String(n).padStart(12,'0');
const [userA,userB,campaignA,campaignB,campaignC]=[1,2,3,4,5].map(id);
const campaign=(campaignId,overrides={})=>({id:campaignId,name:campaignId,createdAt:'2026-12-01T10:00:00.000Z',...overrides});
function memoryStorage(initial={}){
 const values=new Map(Object.entries(initial));
 return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),values};
}

test('campaign recency is isolated per account and keeps only the last opened campaign',()=>{
 const storage=memoryStorage();
 const first=markCampaignOpened(storage,userA,campaignA,new Date('2026-12-02T09:00:00Z'));
 assert.equal(first[campaignA],'2026-12-02T09:00:00.000Z');
 markCampaignOpened(storage,userA,campaignB,new Date('2026-12-02T10:00:00Z'));
 assert.deepEqual(readCampaignRecency(storage,userA),{
  [campaignA]:'2026-12-02T09:00:00.000Z',[campaignB]:'2026-12-02T10:00:00.000Z',
 });
 assert.deepEqual(readCampaignRecency(storage,userB),{});
 assert.equal(selectRecentCampaign([campaign(campaignA),campaign(campaignB)],readCampaignRecency(storage,userA)).id,campaignB);
});

test('server last-opened and updated timestamps are only fallbacks',()=>{
 const storage=memoryStorage();
 const older=campaign(campaignA,{lastOpenedAt:'2026-12-02T11:00:00.000Z'});
 const newer=campaign(campaignB,{updatedAt:'2026-12-02T12:00:00.000Z'});
 assert.equal(selectRecentCampaign([older,newer],{}).id,campaignA);
 markCampaignOpened(storage,userA,campaignC,new Date('2026-12-02T13:00:00Z'));
 assert.equal(selectRecentCampaign([older,newer,campaign(campaignC)],readCampaignRecency(storage,userA)).id,campaignC);
});

test('invalid storage content and unavailable campaigns fall back safely',()=>{
 const broken={getItem:()=>'{not json',setItem:()=>{throw new Error('quota')}};
 assert.deepEqual(readCampaignRecency(broken,userA),{});
 assert.doesNotThrow(()=>markCampaignOpened(broken,userA,campaignA));
 const stale={[campaignA]:'2026-12-02T10:00:00.000Z'};
 assert.equal(selectRecentCampaign([campaign(campaignB,{createdAt:'2026-12-03T10:00:00.000Z'})],stale).id,campaignB);
 assert.equal(selectRecentCampaign([],stale),null);
});
