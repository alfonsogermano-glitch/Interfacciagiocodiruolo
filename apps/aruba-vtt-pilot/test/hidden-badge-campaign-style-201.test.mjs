import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Schede list hidden badge is compact and defined (bold Phosphor eye, palette badge)',()=>{
 const row=read('../src/ArubaSessionSheetRow.tsx');
 assert.match(row,/h-\[18px\] w-\[18px\] items-center justify-center rounded-full border border-\[var\(--dash-border-soft\)\] bg-\[var\(--dash-panel\)\] text-\[var\(--dash-text-strong\)\] shadow-sm/);
 assert.match(row,/<EyeOff weight="bold" className="h-3 w-3"\/>/);
 assert.doesNotMatch(row,/bg-black\/75/);
});

test('sheet portrait hidden badge matches the Campaign detail badge',()=>{
 const portrait=read('../../../src/app/components/session/shared/DraggablePortrait.tsx');
 assert.match(portrait,/border-\[var\(--dash-border-soft\)\] bg-\[var\(--dash-panel\)\] text-\[var\(--dash-text-strong\)\] shadow-sm/);
 assert.match(portrait,/<EyeOff weight="bold" className="h-\[18px\] w-\[18px\]" \/>/);
});

test('Personaggi campaign PNG/monster cards expose the hidden badge',()=>{
 const page=read('../../../src/app/components/gm/MyCharactersPage.tsx');
 const start=page.indexOf('item.campaignItem?<EntityCard');
 assert.ok(start>0);
 const block=page.slice(start,page.indexOf('</EntityCard>:null',start));
 assert.match(block,/hiddenBadge=\{item\.campaignItem\.visibleToPlayers === false\}/);
});
