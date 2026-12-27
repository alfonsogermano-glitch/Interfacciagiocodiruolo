import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const readBytes=file=>readFileSync(new URL(file,import.meta.url));

test('polaroid key uses bottom-right variant and 3D claws stay fully inside the photo corner',()=>{
 const portrait=read('../../../src/app/components/shared/PolaroidPortrait.tsx');
 assert.match(portrait,/decorationKind\?:'magnifier'\|'key'\|'stamp'\|'claws'/);
 assert.match(portrait,/decorationKind==='key'\?'right-\[-1px\] bottom-\[32px\] w-\[30%\] -rotate-\[28deg\]'/);
 assert.match(portrait,/decorationKind==='claws'\?'right-\[3px\] top-\[8px\] w-\[40%\]'/);
 assert.match(portrait,/decorationKind==='claws'\?\{filter:'drop-shadow/);
});

test('3D claw slashes include bevel, shadow and gradient layers; list stamp is transparent RGBA',()=>{
 const claws=read('../src/assets/monster-claw-slashes.svg');
 assert.match(claws,/feDropShadow/);
 assert.match(claws,/id="lip"/);
 assert.match(claws,/id="gouge"/);
 assert.match(claws,/id="core"/);
 const stamp=readBytes('../src/assets/classified-stamp-round.png');
 assert.deepEqual([...stamp.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 assert.equal(stamp[25],6,'PNG must be RGBA with transparency');
 assert.ok(statSync(new URL('../src/assets/classified-stamp-round.png',import.meta.url)).size>20000);
});
