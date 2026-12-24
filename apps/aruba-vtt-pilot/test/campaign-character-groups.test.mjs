import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const home=readFileSync(new URL('../src/ArubaCampaignHome.tsx',import.meta.url),'utf8');
const page=readFileSync(new URL('../../../src/app/components/gm/MyCharactersPage.tsx',import.meta.url),'utf8');

test('campaign characters include GM-owned non-claimable sheets, without duplicating premades',()=>{
 assert.match(home,/gmRow\.characters\.filter\(character=>availability\.get\(character\.id\)!==true\)/);
 assert.match(home,/gmCharacters\.map\(character=>characterCard\(character,campaign\.ownerId\)\)/);
 assert.match(home,/gmRow\.characters\.filter\(character=>availability\.get\(character\.id\)===true\)/);
});

test('claimed characters remain in the player main section while GM premades retain their menu',()=>{
 assert.match(page,/campaigns\.some\(campaign => campaign\.id === c\.campaignId\)/);
 assert.match(page,/c\.originalOwnerProfileId == null \|\| c\.originalOwnerProfileId === c\.ownerProfileId/);
 assert.match(page,/filteredCharacters\.filter\(c => !isOwnPremade\(c\)\)/);
 assert.match(page,/groupedOwnPremades\.map\(char => renderCharacterCard/);
 assert.match(page,/label: 'Rilascia al GM'/);
});
