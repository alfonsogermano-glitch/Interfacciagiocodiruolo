import test from 'node:test';
import assert from 'node:assert/strict';
import {subscribeCampaignPresence} from '../src/campaign-presence-stream.mjs';

const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('campaign presence shares one stream, reports pushes and clears stale state on failure',async()=>{
 const sources=[],timers=new Map();
 class Source{
  constructor(url){this.url=url;this.listeners={};sources.push(this);}
  addEventListener(name,fn){this.listeners[name]=fn;}
  close(){this.closed=true;}
  emit(people){this.listeners.presence({data:JSON.stringify({participants:people})});}
 }
 let serial=0,reads=0;
 const options={EventSourceImpl:Source,fetchSnapshot:async()=>{reads++;return [];},
  setIntervalImpl:fn=>{const key=++serial;timers.set(key,fn);return key;},
  clearIntervalImpl:key=>timers.delete(key)};
 const first=[],second=[];
 const stop1=subscribeCampaignPresence('campaign',people=>first.push(people),options);
 const stop2=subscribeCampaignPresence('campaign',people=>second.push(people),options);
 assert.equal(sources.length,1);
 sources[0].emit([{id:'player',isOnline:true}]);
 assert.equal(second.at(-1)[0].id,'player');
 assert.equal(timers.size,0);
 sources[0].onerror();
 await tick();
 assert.deepEqual(first.at(-1),[]);
 assert.equal(reads,1);
 assert.equal(timers.size,1);
 sources[0].emit([{id:'player',isOnline:false}]);
 assert.equal(first.at(-1)[0].isOnline,false);
 assert.equal(timers.size,0);
 stop1();assert.equal(sources[0].closed,undefined);
 stop2();assert.equal(sources[0].closed,true);
});

test('campaign list passive stream cannot mark the browser as present',()=>{
 let opened='';
 class Source{constructor(url){opened=url;}addEventListener(){}close(){}}
 const unsubscribe=subscribeCampaignPresence('passive-campaign',()=>{}, {EventSourceImpl:Source},true);
 assert.match(opened,/\?watch=1$/);
 unsubscribe();
});

test('change events notify listeners without requiring a presence payload',()=>{
 class Source{
  constructor(){this.listeners={};}
  addEventListener(name,fn){this.listeners[name]=fn;}
  close(){}
 }
 let source,changes=0;
 const unsubscribe=subscribeCampaignPresence('changes',()=>{},{EventSourceImpl:class extends Source{
  constructor(){super();source=this;}
 },onChange:()=>{changes++;}});
 source.listeners['campaign-changed']();
 assert.equal(changes,1);
 source.listeners.open();
 assert.equal(changes,2,'reconnect requests an authoritative resync');
 unsubscribe();
 source.listeners['campaign-changed']();
 source.listeners.open();
 assert.equal(changes,2);
});

test('a late fallback read cannot overwrite a newer pushed snapshot',async()=>{
 let source,resolveRead;
 const seen=[];
 class Source{
  constructor(){source=this;this.listeners={};}
  addEventListener(name,fn){this.listeners[name]=fn;}
  close(){}
 }
 const stop=subscribeCampaignPresence('late-read',people=>seen.push(people),{
  EventSourceImpl:Source,
  fetchSnapshot:()=>new Promise(resolve=>{resolveRead=resolve;}),
  setIntervalImpl:()=>1,clearIntervalImpl:()=>{},
 });
 source.onerror();
 source.listeners.presence({data:JSON.stringify({participants:[{id:'fresh',isOnline:true}]})});
 resolveRead([{id:'stale',isOnline:false}]);
 await tick();
 assert.equal(seen.at(-1)[0].id,'fresh');
 stop();
});
