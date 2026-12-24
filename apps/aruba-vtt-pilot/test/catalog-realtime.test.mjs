import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {subscribeCatalogEvents} from '../src/catalog-event-client.mjs';
test('catalog client refreshes on changes and reconnect, with no polling or callbacks after close',()=>{
 let instance,calls=0;
 class Source{
  constructor(url){this.url=url;this.events={};instance=this;}
  addEventListener(name,fn){this.events[name]=fn;}
  close(){this.closed=true;}
 }
 const stop=subscribeCatalogEvents(()=>calls++,{EventSourceImpl:Source});
 assert.equal(instance.url,'/vtt/catalog/events');
 instance.events.open();instance.events['catalog-changed']();
 assert.equal(calls,2);
 stop();instance.events.open();assert.equal(calls,2);
 assert.equal(instance.closed,true);
});
test('catalog invalidations re-read lists without remounting an open editor',()=>{
 const adapter=readFileSync(new URL('../src/ArubaOriginalCatalog.tsx',import.meta.url),'utf8');
 const page=readFileSync(new URL('../../../src/app/components/gm/MyCharactersPage.tsx',import.meta.url),'utf8');
 assert.match(adapter,/if\(detailRef\.current\)\{queued\.current=true;return;\}/);
 assert.match(adapter,/catalogRevision=\{catalogRevision\}/);
 assert.doesNotMatch(adapter,/key=\{catalogRevision\}/);
 for(const name of ['load','loadNpcs','loadMonstersList'])
  assert.match(page,new RegExp(`void ${name}\\(\\); \\}, \\[user\\?\\.id, catalogRevision\\]`));
});
