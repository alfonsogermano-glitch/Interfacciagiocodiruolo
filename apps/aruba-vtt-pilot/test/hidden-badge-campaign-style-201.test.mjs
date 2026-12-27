import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('HiddenClassifiedStamp uses the round stamp, palette tooltip and shared contour style',()=>{
 const stamp=read('../../../src/app/components/session/shared/HiddenClassifiedStamp.tsx');
 assert.match(stamp,/import classifiedStampRound from '.*classified-stamp-round\.png'/);
 assert.match(stamp,/import \{ Tooltip, TooltipContent, TooltipTrigger \} from '\.\.\/\.\.\/ui\/tooltip'/);
 assert.match(stamp,/<TooltipContent side="right">Nascosto<\/TooltipContent>/);
 assert.match(stamp,/pointer-events-auto \$\{className\}/);
 assert.match(stamp,/block h-auto w-full cursor-help object-contain/);
 assert.match(stamp,/opacity = 0\.82/);
 assert.match(stamp,/const style: CSSProperties = \{ opacity, filter: STAMP_FILTER \}/);
 assert.match(stamp,/drop-shadow\(0 0 1px #f7ecd8\)/);
 assert.match(stamp,/drop-shadow\(0 2px 4px rgba\(0,0,0,\.9\)\)/);
});

test('Aruba tooltip bubble is portaled with fixed positioning so it is never clipped by card borders',()=>{
 const tooltip=read('../src/ArubaTooltip.tsx');
 assert.match(tooltip,/import \{createPortal\} from 'react-dom'/);
 assert.match(tooltip,/position:'fixed'/);
 assert.match(tooltip,/zIndex:1300/);
 assert.match(tooltip,/className="aruba-tooltip-bubble aruba-tooltip-portal"/);
 assert.match(tooltip,/createPortal\([\s\S]*document\.body\)/);
});

test('Schede list hidden PNG/monster row keeps the round stamp right of portrait behind text',()=>{
 const row=read('../src/ArubaSessionSheetRow.tsx');
 assert.match(row,/import \{HiddenClassifiedStamp\} from '.*HiddenClassifiedStamp'/);
 assert.match(row,/<HiddenClassifiedStamp\s+className="absolute right-\[38px\] top-1\/2 z-\[1\] w-\[46px\] -translate-y-1\/2"\/>/);
 assert.match(row,/relative z-\[2\] min-w-0/);
 const css=read('../src/styles.css');
 assert.doesNotMatch(css,/aruba-hidden-thumb|aruba-hidden-stamp/);
});

test('sheet portrait hidden badge uses the round CLASSIFIED stamp top-left instead of the eye',()=>{
 const portrait=read('../../../src/app/components/session/shared/DraggablePortrait.tsx');
 assert.match(portrait,/import \{ HiddenClassifiedStamp \} from '\.\/HiddenClassifiedStamp'/);
 assert.match(portrait,/<HiddenClassifiedStamp[\s\S]*opacity=\{0\.68\}[\s\S]*className=\{`absolute z-\[4\] w-\[46%\]/);
 assert.match(portrait,/left-\[2%\] top-\[2%\]/);
 assert.doesNotMatch(portrait,/EyeSlashIcon/);
});

test('Personaggi and Campagna PNG/monster cards use round top-left hiddenStamp, key bottom-right and 3D claws',()=>{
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
 assert.equal((card.match(/<HiddenClassifiedStamp className="absolute left-\[1px\] top-\[[12]px\] z-\[4\]/g)??[]).length,2);
 assert.match(card,/className="absolute left-\[1px\] top-\[2px\] z-\[4\] w-\[48%\]" opacity=\{0\.68\}/);
 assert.match(card,/className="absolute left-\[1px\] top-\[1px\] z-\[4\] w-\[64%\]"/);
});
