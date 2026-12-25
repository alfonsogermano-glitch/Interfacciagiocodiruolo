import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('Aruba dice appearance persists per user and campaign with the original validator',()=>{
 const src=readFileSync(new URL('../src/ArubaDiceAppearanceContext.tsx',import.meta.url),'utf8');
 assert.match(src,/hollowgate\.aruba\.dice-styles:\$\{userId\}:\$\{campaignId\}/);
 assert.match(src,/completeStandardDiceStyles\(next\)/);
 assert.match(src,/window\.localStorage\.setItem\(storageKey\(userId,campaignId\)/);
 assert.match(src,/useArubaDiceScope\(\)/);
 assert.doesNotMatch(src,/Personalizzazione dadi non disponibile/);
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(main,/<DiceAppearanceProvider><App\/>/);
});
