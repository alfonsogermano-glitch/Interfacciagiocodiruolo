import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page = readFileSync(new URL('../../../src/app/components/gm/MyCharactersPage.tsx', import.meta.url), 'utf8');
const catalog = readFileSync(new URL('../src/ArubaCatalogService.ts', import.meta.url), 'utf8');
const vite = readFileSync(new URL('../vite.config.mjs', import.meta.url), 'utf8');

test('character page resolves claims through the Aruba multi-character adapter', () => {
  assert.match(page, /loadAvailableCharactersInCampaigns, claimCharacter, releaseCharacter/);
  assert.match(vite, /charactersService'\)return resolve\(root,'src\/ArubaCatalogService\.ts'\)/);
  assert.match(catalog, /claimCharacter\(id:string\)\{[\s\S]*?\/vtt\/player-characters\/\$\{id\}\/claim/);
  assert.match(catalog, /releaseCharacter\(id:string\)\{[\s\S]*?\/vtt\/player-characters\/\$\{id\}\/release/);
});

test('legacy single-character rejection is not the Aruba claim path', () => {
  const service = readFileSync(new URL('../../../src/services/supabase/charactersService.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(service, /vincolo "un solo PG attivo per campagna"/);
  const legacy = readFileSync(new URL('../../../supabase/functions/server/index.tsx', import.meta.url), 'utf8');
  assert.match(legacy, /Hai già un personaggio in questa campagna/);
});
