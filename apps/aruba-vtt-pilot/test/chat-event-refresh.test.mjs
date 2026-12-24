import test from 'node:test';
import assert from 'node:assert/strict';
import {subscribeChatRefresh} from '../src/chat-event-refresh.mjs';
test('chat refresh queues invalidation during a pending read and stops after cleanup',async()=>{
 let callback,release,calls=0,stopped=false;
 const stop=subscribeChatRefresh('campaign',async()=>{
  calls++;
  if(calls===1)await new Promise(resolve=>{release=resolve;});
 },{subscribe:(_id,_presence,options)=>{
  callback=options.onChatChange;return()=>{stopped=true;};
 }});
 callback();callback();
 assert.equal(calls,1);
 release();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,2);
 stop();callback();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,2);assert.equal(stopped,true);
});
test('private refresh uses only private invalidation listener',()=>{
 let options;
 const stop=subscribeChatRefresh('campaign',async()=>{},{
  privateChat:true,subscribe:(_id,_presence,value)=>{options=value;return()=>{};},
 });
 assert.equal(typeof options.onPrivateChatChange,'function');
 assert.equal(options.onChatChange,undefined);stop();
});
