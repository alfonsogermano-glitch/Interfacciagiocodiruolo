import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page = readFileSync(new URL('../../../src/app/components/gm/MyCharactersPage.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

test('owned precompilati remain owned but render in a separate section', () => {
  assert.match(page, /groupedOwnPremades = charFilter === 'all'[\s\S]*?filter\(isOwnPremade\)/);
  assert.match(page, /mainCharacters = charFilter === 'all'[\s\S]*?filter\(c => !isOwnPremade\(c\)\)/);
  assert.match(page, /Precompilati per i giocatori/);
  assert.match(page, /groupedOwnPremades\.map\(char => renderCharacterCard\(char, charViewMode\)\)/);
  assert.match(page, /availableCharacters\.map\(char => renderAvailableCharacterCard\(char\)\)/);
});

test('new character library shares the old page content inset', () => {
  assert.match(css, /\.main-workspace-row>\.content:has\(input\[placeholder="Cerca personaggi\.\.\."\]\)\{padding:24px;/);
  assert.match(css, /\.main-workspace-row>\.content:has\(input\[placeholder="Cerca personaggi\.\.\."\]\) h2\{/);
});
