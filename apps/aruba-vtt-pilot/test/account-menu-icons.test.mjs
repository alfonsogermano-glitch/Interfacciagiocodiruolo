import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const topbar=readFileSync(new URL('../../../src/app/layout/TopBar.tsx',import.meta.url),'utf8');
test('account menu keeps all four items and uses the Phosphor icon set',()=>{
 for(const label of ['News e Novità','Segnala un Bug','Impostazioni','Esci'])
  assert.ok(topbar.includes(label),label);
 assert.match(topbar,/import \{ NewspaperIcon, BugIcon, GearIcon, SignOutIcon \} from '@phosphor-icons\/react'/);
 for(const [icon,label] of [['NewspaperIcon','News e Novità'],['BugIcon','Segnala un Bug'],
  ['GearIcon','Impostazioni'],['SignOutIcon','Esci']])
  assert.match(topbar,new RegExp(`<${icon}[^>]*/> ${label}`));
 assert.doesNotMatch(topbar,/<Newspaper className[^>]*> News|<Bug className[^>]*> Segnala|<Settings className[^>]*> Impostazioni|<LogOut className[^>]*> Esci/);
});
