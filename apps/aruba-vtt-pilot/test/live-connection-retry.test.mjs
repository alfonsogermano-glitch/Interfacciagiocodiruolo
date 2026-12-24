import test from 'node:test';
import assert from 'node:assert/strict';
import {createArubaLiveRetry,LIVE_RETRY_DELAYS} from '../src/ArubaLiveConnectionRetry.mjs';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('live retry schedules one bounded attempt at a time and reports exhaustion',async()=>{
 assert.ok(LIVE_RETRY_DELAYS.length>=6&&LIVE_RETRY_DELAYS.every(ms=>Number.isSafeInteger(ms)&&ms>=0));
 let connects=0,exhausted=0;
 const policy=createArubaLiveRetry({delays:[2,2],connect:()=>connects++,onExhausted:()=>exhausted++});
 assert.equal(policy.schedule(),true);
 assert.equal(policy.schedule(),false,'only one retry may be pending');
 await wait(25);
 assert.equal(connects,1);
 assert.equal(policy.schedule(),true);
 await wait(25);
 assert.equal(connects,2);
 assert.equal(policy.schedule(),false);
 assert.equal(exhausted,1);
 assert.equal(connects,2);
});

test('live retry resets after a verified connection and cancels on stop',async()=>{
 let connects=0,cancelled=0;
 const resetting=createArubaLiveRetry({delays:[2,2],connect:()=>connects++,onExhausted:()=>cancelled++});
 assert.equal(resetting.schedule(),true);
 resetting.reset();
 await wait(25);
 assert.equal(connects,0,'reset clears the pending retry');
 assert.equal(resetting.schedule(),true);
 await wait(25);
 assert.equal(connects,1);
 resetting.reset();
 assert.equal(resetting.schedule(),true);
 await wait(25);
 assert.equal(connects,2);
 let cancelledRuns=0;
 const stopping=createArubaLiveRetry({delays:[20],connect:()=>cancelledRuns++,onExhausted:()=>{}});
 assert.equal(stopping.schedule(),true);
 assert.equal(stopping.pending,true);
 stopping.cancel();
 await wait(35);
 assert.equal(cancelledRuns,0,'cancelled retry must never fire');
 assert.equal(stopping.pending,false);
 assert.equal(stopping.schedule(),false);
 assert.equal(cancelled,0);
});

test('live component retries only pre-room signaling failures and cancels on host loss or stop',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../src/ArubaGmLiveScene.jsx',import.meta.url),'utf8');
 assert.match(source,/createArubaLiveRetry\(\{connect:\(\)=>connectOnce\(\),onExhausted:\(\)=>\{/);
 assert.match(source,/if\(!isCurrent\(\)\)return;\s*signalingReady=false;setState\('connecting'\);\s*void client\.connectWithTurn\(window\.fetch\.bind\(window\)\)\.catch\(/);
 assert.match(source,/function closeTransport\(\)\{open=false;retryPolicy\.cancel\(\);client\.disconnect\(\);binding\?\.close\(\);binding=null;\}/);
 assert.match(source,/if\(event\.state==='disconnected'\)\{[\s\S]*?if\(expectedRole==='player'&&signalingReady\)\{[\s\S]*?retryPolicy\.cancel\(\);playerWasConnected\.current=false;onHostDisconnected\(\);[\s\S]*?\}else retryPolicy\.schedule\(\);/);
 assert.match(source,/if\(expectedRole==='gm'\)\{[\s\S]*?onChannelReady\(true\);retryPolicy\.reset\(\);/);
 assert.match(source,/PERMANENT_LIVE_ERROR\.test\(error\.message\)/);
});
