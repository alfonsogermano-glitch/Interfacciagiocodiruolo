import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('chat action trigger is inside each card and never expands the right gutter',()=>{
 const panel=readFileSync(new URL('../../../src/app/components/session/SessionChatPanel.tsx',import.meta.url),'utf8');
 const card=readFileSync(new URL('../../../src/app/components/session/dice/DiceRollHistoryCard.tsx',import.meta.url),'utf8');
 assert.match(panel,/data-chat-kebab className="absolute right-1 top-1 z-40 h-5 w-5"/);
 assert.doesNotMatch(panel,/absolute -right-5 inset-y-0/);
 assert.match(panel,/chatActions=\{kebab\}/);
 assert.match(card,/variant === 'chat' && chatActions/);
 assert.match(card,/relative mt-0\.5 rounded-lg/);
 assert.match(panel,/py-2 pl-3 pr-8 text-sm/);
 assert.match(panel,/const canDelete = Boolean\(user && \(isGm/);
 assert.match(panel,/item\.roll\.rollerId : item\.message\.senderId/);
 assert.match(panel,/\{canDelete && <Tooltip><TooltipTrigger asChild><button\s+type="button"\s+aria-label="Cancella"/);
 assert.match(panel,/\(canDelete \? 1 : 0\)/);
});

test('chat roll cards have a noninteractive bottom-right watermark and themed action tooltips',()=>{
 const panel=readFileSync(new URL('../../../src/app/components/session/SessionChatPanel.tsx',import.meta.url),'utf8');
 const card=readFileSync(new URL('../../../src/app/components/session/dice/DiceRollHistoryCard.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../src/legacy-wizard.css',import.meta.url),'utf8');
 assert.match(card,/variant === 'chat' && <Dices data-chat-roll-watermark aria-hidden="true"/);
 assert.match(card,/pointer-events-none absolute bottom-1 right-1/);
 assert.match(card,/relative z-\[1\]/);
 assert.match(panel,/p-1 text-red-500 shadow-sm/);
 for(const title of ['Reagisci con emoji','Citazione','Cancella']){
  assert.ok(!panel.includes(`title="${title}"`),'native title removed: '+title);
  assert.ok(panel.includes(`<TooltipContent side="left">${title}</TooltipContent>`));
 }
 assert.match(css,/background:var\(--dash-panel,#26251e\)/);
 assert.match(css,/color:var\(--dash-text,#f1e2c1\)/);
});
