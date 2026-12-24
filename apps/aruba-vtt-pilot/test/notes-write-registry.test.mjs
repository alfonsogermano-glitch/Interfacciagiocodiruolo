import test from 'node:test';
import assert from 'node:assert/strict';
import {registerArubaNoteWrite,awaitArubaNoteWrites,subscribeArubaNoteError}
 from '../src/ArubaNotesWriteRegistry.mjs';
test('closing waits for last character note save and rejects if it failed',async()=>{
 const c='a',e='b';let release;
 const wait=new Promise(resolve=>{release=resolve;});
 registerArubaNoteWrite(c,e,'n1',wait);
 let finished=false;
 const pending=awaitArubaNoteWrites(c,e).then(()=>{finished=true;});
 await Promise.resolve();assert.equal(finished,false);
 release();await pending;assert.equal(finished,true);
 let reject;
 const broken=new Promise((_,r)=>{reject=r;});
 const errors=[];const off=subscribeArubaNoteError(c,e,x=>errors.push(x));
 registerArubaNoteWrite(c,e,'n1',broken);
 const closing=assert.rejects(()=>awaitArubaNoteWrites(c,e),/non salvato/);
 reject(Error('Contenuto non salvato'));await closing;
 await Promise.resolve();
 assert.equal(errors.at(-1),'Contenuto non salvato');
 await assert.rejects(()=>awaitArubaNoteWrites(c,e),/non salvato/);
 off();
 const fixed=Promise.resolve();
 registerArubaNoteWrite(c,e,'n1',fixed);await fixed;
 await Promise.resolve();awaitArubaNoteWrites(c,e);
});
test('writes from separate character contexts never block each other',async()=>{
 let release;
 const pending=new Promise(resolve=>{release=resolve;});
 registerArubaNoteWrite('camp','character-A','note',pending);
 await awaitArubaNoteWrites('camp','character-B');
 release();await awaitArubaNoteWrites('camp','character-A');
});
test('success on a different tab cannot erase an unsaved tab failure',async()=>{
 registerArubaNoteWrite('isolation','entity','broken',Promise.reject(Error('Tab A non salvata')));
 await assert.rejects(()=>awaitArubaNoteWrites('isolation','entity'),/Tab A/);
 registerArubaNoteWrite('isolation','entity','other',Promise.resolve());
 await assert.rejects(()=>awaitArubaNoteWrites('isolation','entity'),/Tab A/);
 registerArubaNoteWrite('isolation','entity','broken',Promise.resolve());
 await awaitArubaNoteWrites('isolation','entity');
});
test('leaving drains writes added while the original pending batch settles',async()=>{
 let releaseA,releaseB;
 const a=new Promise(r=>{releaseA=r;});
 const b=new Promise(r=>{releaseB=r;});
 registerArubaNoteWrite('drain','entity','a',a);
 let closed=false;
 const close=awaitArubaNoteWrites('drain','entity').then(()=>{closed=true;});
 registerArubaNoteWrite('drain','entity','b',b);
 releaseA();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(closed,false);
 releaseB();await close;
 assert.equal(closed,true);
});
test('a throwing presentation listener cannot change persistence results',async()=>{
 const off=subscribeArubaNoteError('observer','entity',()=>{throw Error('view failed');});
 registerArubaNoteWrite('observer','entity','note',Promise.resolve());
 await awaitArubaNoteWrites('observer','entity');
 off();
});
