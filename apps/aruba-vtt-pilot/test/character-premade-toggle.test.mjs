import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const page = readFileSync(new URL('../../../src/app/components/gm/MyCharactersPage.tsx', import.meta.url), 'utf8');
const menu = readFileSync(new URL('../../../src/app/components/session/shared/EntityKebabMenu.tsx', import.meta.url), 'utf8');

test('owned premades use the same icon in section and menu', () => {
  assert.match(page, /icon: <UserCog className="h-4 w-4" \/>/);
  assert.match(page, /<UserCog className="h-4 w-4" \/> Precompilati per i giocatori/);
});

test('premade toggle has visible ON/OFF and no nested switch button', () => {
  assert.match(page, /toggleChecked: !!char\.availableForPlayers/);
  assert.doesNotMatch(page, /trailing: <Switch checked=\{!!char\.availableForPlayers\}/);
  assert.match(menu, /aria-pressed=\{item\.toggleChecked\}/);
  assert.doesNotMatch(menu, /item\.toggleChecked \? 'ON' : 'OFF'/);
  assert.match(menu, /aria-label=\{item\.toggleChecked === undefined \? undefined : `\$\{item\.label\}: \$\{item\.toggleChecked \? 'attivo' : 'disattivato'\}`\}/);
  assert.match(menu, /getPropertyValue\('--dash-accent'\)/);
});
