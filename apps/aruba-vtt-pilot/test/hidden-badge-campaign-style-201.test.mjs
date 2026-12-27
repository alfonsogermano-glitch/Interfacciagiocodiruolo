import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('Schede list hidden PNG/monster thumbnail shows the round CLASSIFIED stamp bottom-right without red ring',()=>{
 const row=read('../src/ArubaSessionSheetRow.tsx');
 assert.match(row,/import classifiedStampRound from '\.\/assets\/classified-stamp-round\.png'/);
 assert.doesNotMatch(row,/aruba-hidden-thumb|hiddenSealC/);
 assert.match(row,/<img data-hidden-stamp src=\{classifiedStampRound\} alt="Nascosto ai giocatori"/);
 assert.match(row,/aruba-hidden-stamp pointer-events-none absolute right-\[38px\] top-1\/2 z-\[1\] h-\[46px\] w-\[46px\] -translate-y-1\/2 object-contain/);
 assert.match(row,/relative z-\[2\] min-w-0/);
 const css=read('../src/styles.css');
 assert.doesNotMatch(css,/aruba-hidden-thumb/);
 assert.match(css,/\.aruba-hidden-stamp\{[\s\S]*opacity:\.82;[\s\S]*drop-shadow\(0 0 1px #f7ecd8\)[\s\S]*drop-shadow\(0 2px 4px rgba\(0,0,0,\.9\)\)/);
});

test('sheet portrait hidden badge uses the CLASSIFIED stamp instead of the eye',()=>{
 const portrait=read('../../../src/app/components/session/shared/DraggablePortrait.tsx');
 assert.match(portrait,/import classifiedStamp from/);
 assert.match(portrait,/data-hidden-stamp src=\{classifiedStamp\}/);
 assert.doesNotMatch(portrait,/EyeSlashIcon/);
});

test('Personaggi and Campagna PNG/monster cards use hiddenStamp, key bottom-right and 3D claws',()=>{
 const page=read('../../../src/app/components/gm/MyCharactersPage.tsx');
 assert.match(page,/import monsterClaws from '.*monster-claw-slashes\.svg'/);
 assert.match(page,/paperDecorationUrl=\{kind === 'npc' \? npcPaperDecorationUrl : monsterClaws\}/);
 assert.match(page,/paperDecorationKind=\{kind === 'npc' \? 'key' : 'claws'\}/);
 assert.match(page,/hiddenStamp=\{!entity\.visibleToPlayers\}/);
 const campaignBlock=page.slice(page.indexOf('item.campaignItem?<EntityCard'),page.indexOf('</EntityCard>:null'));
 assert.match(campaignBlock,/hiddenStamp=\{item\.campaignItem\.visibleToPlayers === false\}/);
 assert.match(campaignBlock,/paperDecorationKind=\{item\.campaignItem\.kind === 'monsters' \? 'claws' : 'key'\}/);
 const home=read('../src/ArubaCampaignHome.tsx');
 assert.match(home,/import monsterClaws from '\.\/assets\/monster-claw-slashes\.svg'/);
 assert.match(home,/paperDecorationKind=\{kind==='npc'\?'key':'claws'\}/);
 assert.match(home,/hiddenStamp=\{item\.visibleToPlayers===false\}/);
 const card=read('../../../src/app/components/session/shared/EntityCard.tsx');
 assert.match(card,/hiddenStamp\?: boolean/);
 assert.equal((card.match(/data-hidden-stamp src=\{classifiedStamp\}/g)??[]).length,2);
});
