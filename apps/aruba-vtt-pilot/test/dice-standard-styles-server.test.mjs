import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../src/ArubaDiceAppearanceContext.tsx',import.meta.url),'utf8');
test('dice appearance uses the authenticated per-campaign server endpoint with local cache',()=>{
 assert.match(src,/\/vtt\/campaigns\/\$\{encodeURIComponent\(campaignId\)\}\/dice-standard-styles/);
 assert.match(src,/serverSync=scope\?\.standardStylesEnabled===true/);
 assert.match(src,/method:'PUT'/);
 assert.match(src,/cacheStyles\(userId,campaignId,saved\)/);
 assert.match(src,/readStyles\(userId,campaignId\)/);
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(main,/standardStylesEnabled:user\.diceStandardStylesEnabled===true/);
 const client=readFileSync(new URL('../src/client.mjs',import.meta.url),'utf8');
 assert.match(client,/diceStandardStylesEnabled:c\.diceStandardStyles\?\.read===true/);
 const api=readFileSync(new URL('../../aruba-api/src/dice-standard-style-service.mjs',import.meta.url),'utf8');
 assert.match(api,/save_member_dice_standard_styles/);
 assert.match(api,/list_member_dice_standard_styles/);
});
