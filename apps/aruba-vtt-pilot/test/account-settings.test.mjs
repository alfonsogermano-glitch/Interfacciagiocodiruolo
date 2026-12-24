import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PALETTES,normalizeSettings,readSettings,writeSettings,settingsKey} from '../src/account-settings.mjs';
const component=readFileSync(new URL('../src/ArubaAccountSettings.tsx',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
test('original language and all nine palettes survive without a storage mode switch',()=>{
 assert.equal(PALETTES.length,9);
 assert.match(component,/Italiano/);
 assert.match(component,/English/);
 assert.doesNotMatch(component,/Modalità salvataggio|Cloud Supabase|name="saveMode"/);
 assert.match(main,/saveMode:'local'/);
});
test('preferences are scoped to a user and invalid or legacy cloud values cannot be saved',()=>{
 const values=new Map();
 const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 writeSettings('one',{language:'en',palette:'blood',saveMode:'cloud'},storage);
 assert.deepEqual(readSettings('one',storage),{language:'en',palette:'blood'});
 assert.deepEqual(readSettings('two',storage),{language:'it',palette:'noir'});
 assert.deepEqual(normalizeSettings({palette:'invalid',language:'zz',saveMode:'cloud'}),{language:'it',palette:'noir'});
 assert.notEqual(settingsKey('one'),settingsKey('two'));
});
test('administration is gated on the authenticated Aruba role, not email or local storage',()=>{
 assert.match(component,/user\.role==='admin'/);
 assert.doesNotMatch(component,/alfonso\.germano|localStorage|SupabaseDebug|AdminUsersPanel/);
 assert.match(main,/loadPilotSession\(fetcher\)/);
});
