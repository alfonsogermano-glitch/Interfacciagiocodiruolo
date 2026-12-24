import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createCatalogEventStream} from '../src/catalog-event-stream.mjs';
test('catalog stream subscribes only to authenticated user and closes on revocation',async()=>{
 let callback,subscribed,unsubscribed=false,valid=true;
 const service=createCatalogEventStream({changes:{subscribe(id,fn){
  subscribed=id;callback=fn;return()=>{unsubscribed=true;};
 }}});
 const response=Object.assign(new EventEmitter(),{
  chunks:[],writeHead(code){this.status=code;},write(chunk){this.chunks.push(chunk);return true;},end(){this.ended=true;},
 });
 service.open('verified-user',response,async()=>valid);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(subscribed,'verified-user');
 assert.equal(response.status,200);
 assert.match(response.chunks.join(''),/event: catalog-changed\ndata: \{\}/);
 valid=false;callback();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(response.ended,true);assert.equal(unsubscribed,true);
});
