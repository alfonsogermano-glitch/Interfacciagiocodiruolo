import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('polaroid key uses bottom-right variant and 3D claws stay fully inside the photo corner',()=>{
 const portrait=read('../../../src/app/components/shared/PolaroidPortrait.tsx');
 assert.match(portrait,/decorationKind\?:'magnifier'\|'key'\|'stamp'\|'claws'/);
 assert.match(portrait,/decorationKind==='key'\?'right-\[-1px\] bottom-\[32px\] w-\[30%\] -rotate-\[28deg\]'/);
 assert.match(portrait,/decorationKind==='claws'\?'right-\[3px\] top-\[8px\] w-\[40%\]'/);
 assert.match(portrait,/decorationKind==='claws'\?\{filter:'drop-shadow/);
});

test('3D claw slashes and C wax seal assets include bevel, shadow and gradient layers',()=>{
 const claws=read('../src/assets/monster-claw-slashes.svg');
 assert.match(claws,/feDropShadow/);
 assert.match(claws,/id="lip"/);
 assert.match(claws,/id="gouge"/);
 assert.match(claws,/id="core"/);
 const seal=read('../src/assets/hidden-seal-c.svg');
 assert.match(seal,/id="waxBody"/);
 assert.match(seal,/id="letterShadow"/);
 assert.match(seal,/url\(#letter\)/);
});
