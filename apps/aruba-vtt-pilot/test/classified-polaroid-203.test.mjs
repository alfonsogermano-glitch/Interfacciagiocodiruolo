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
 assert.match(portrait,/decorationKind==='claws'\?'right-\[5px\] bottom-\[22px\] w-\[40%\]'/);
 assert.match(portrait,/decorationKind==='claws'\?\{filter:'drop-shadow\(0 1px 1\.2px rgba\(0, 0, 0, \.6\)\)'\}/);
 assert.match(portrait,/absolute left-\[11px\] right-\[10px\] top-\[82%\] bottom-\[1\.5%\] z-\[1\] flex items-center justify-center/);
 assert.match(portrait,/line-clamp-2 w-full break-words text-center text-\[13px\] leading-\[13px\]/);
});

test('user-provided claws asset is a clean transparent RGBA PNG; list stamp is transparent RGBA',()=>{
 const claws=readBytes('../src/assets/monster-claw-slashes.png');
 assert.deepEqual([...claws.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.equal(int32(claws,16),499);
 assert.equal(int32(claws,20),554);
 assert.equal(claws[25],6,'claws PNG must be RGBA with transparency');
 assert.ok(statSync(new URL('../src/assets/monster-claw-slashes.png',import.meta.url)).size>20000);
 const stamp=readBytes('../src/assets/classified-stamp-round.png');
 assert.deepEqual([...stamp.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.equal(stamp[25],6,'PNG must be RGBA with transparency');
 assert.ok(statSync(new URL('../src/assets/classified-stamp-round.png',import.meta.url)).size>20000);
});
