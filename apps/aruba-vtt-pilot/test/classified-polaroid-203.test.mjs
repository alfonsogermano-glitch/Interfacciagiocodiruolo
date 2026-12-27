import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const readBytes=file=>readFileSync(new URL(file,import.meta.url));
const int32=(bytes,offset)=>bytes.readUInt32BE(offset);

test('polaroid key uses bottom-right variant and 3D claws stay fully inside the photo corner',()=>{
 const portrait=read('../../../src/app/components/shared/PolaroidPortrait.tsx');
 assert.match(portrait,/decorationKind\?:'magnifier'\|'key'\|'stamp'\|'claws'/);
 assert.match(portrait,/decorationKind==='key'\?'right-\[-1px\] bottom-\[32px\] w-\[30%\] -rotate-\[28deg\]'/);
 assert.match(portrait,/decorationKind==='claws'\?'right-\[3px\] top-\[8px\] w-\[40%\]'/);
 assert.match(portrait,/decorationKind==='claws'\?\{filter:'drop-shadow\(0 0 0\.7px rgba\(255, 240, 225, \.7\)\) drop-shadow\(1px 2px 1\.5px rgba\(12, 5, 3, \.78\)\)'\}/);
});

test('user-provided claws asset is a clean transparent RGBA PNG; list stamp is transparent RGBA',()=>{
 const claws=readBytes('../src/assets/monster-claw-slashes.png');
 assert.deepEqual([...claws.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.equal(int32(claws,16),495);
 assert.equal(int32(claws,20),550);
 assert.equal(claws[25],6,'claws PNG must be RGBA with transparency');
 assert.ok(statSync(new URL('../src/assets/monster-claw-slashes.png',import.meta.url)).size>20000);
 const stamp=readBytes('../src/assets/classified-stamp-round.png');
 assert.deepEqual([...stamp.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.equal(stamp[25],6,'PNG must be RGBA with transparency');
 assert.ok(statSync(new URL('../src/assets/classified-stamp-round.png',import.meta.url)).size>20000);
});
