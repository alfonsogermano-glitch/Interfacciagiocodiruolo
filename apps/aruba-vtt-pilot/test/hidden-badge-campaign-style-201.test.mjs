import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Schede list hidden badge uses the defined Campaign style (bold Phosphor eye, palette badge)',()=>{
 const row=read('../src/ArubaSessionSheetRow.tsx');
 assert.match(row,/h-5 w-5 items-center justify-center rounded-full border border-\[var\(--dash-border-soft\)\] bg-\[var\(--dash-panel\)\] text-\[var\(--dash-text-strong\)\] shadow-sm/);
 assert.match(row,/<EyeOff weight="bold" className="h-3\.5 w-3\.5"\/>/);
 assert.doesNotMatch(row,/bg-black\/75/);
});

test('sheet portrait hidden badge matches the Campaign detail badge',()=>{
 const portrait=read('../../../src/app/components/session/shared/DraggablePortrait.tsx');
 assert.match(portrait,/border-\[var\(--dash-border-soft\)\] bg-\[var\(--dash-panel\)\] text-\[var\(--dash-text-strong\)\] shadow-sm/);
 assert.match(portrait,/<EyeOff weight="bold" className="h-\[18px\] w-\[18px\]" \/>/);
});
