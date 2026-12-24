import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const id=n=>'ba000000-0000-4000-8000-'+String(n).padStart(12,'0');
const user=id(1),campaign=id(2);
test('native adapter is scope-gated and maps original dice service names to Aruba services',async()=>{
 const config=readFileSync(new URL('../vite.config.mjs',import.meta.url),'utf8');
 assert.match(config,/diceCustomDiceService[\s\S]{0,240}ArubaDiceLibraryAdapter/);
 assert.match(config,/diceFaceAssetService[\s\S]{0,120}ArubaDiceFaceAssetAdapter/);
 const diceBranch=config.slice(config.indexOf("if(importer?.includes('/src/app/components/session/dice/'))"),config.indexOf('// Specific Notes contexts'));
 assert.doesNotMatch(diceBranch,/ArubaNoteRuntime/);
 const client=readFileSync(new URL('../src/client.mjs',import.meta.url),'utf8');
 assert.match(client,/diceLibraryCoreEnabled/);
 assert.match(client,/diceFaceImagesEnabled/);
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.match(main,/setArubaDiceScope/);
 const scope=readFileSync(new URL('../src/ArubaDiceScope.tsx',import.meta.url),'utf8');
 assert.match(scope,/useSyncExternalStore/);
 assert.match(scope,/setArubaDiceScope/);
 const ruleStart=config.indexOf("if(importer?.endsWith('/NoteModifierMenu.tsx')");
 assert.ok(ruleStart>=0&&ruleStart<config.indexOf("if(importer?.includes('/src/app/components/session/shared/')&&"),
  'Verified Note/Archivio identity rules must run before the generic null context');
 const rules=config.slice(ruleStart,config.indexOf("if(importer?.includes('/src/app/components/session/shared/'))",ruleStart));
 assert.match(rules,/ArubaDiceScope/);
 const tools=readFileSync(new URL('../src/ArubaDiceTools.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(tools,/Cartelle e dadi Custom non sono ancora disponibili/);
 const adapter=readFileSync(new URL('../src/ArubaDiceLibraryAdapter.ts',import.meta.url),'utf8');
 assert.match(adapter,/isArubaDiceLibraryEnabled/);
 assert.match(adapter,/Ricarica la libreria dadi prima dello spostamento/);
});
test('published dice faces never use the legacy deletion path',async()=>{
 const face=readFileSync(new URL('../src/ArubaDiceFaceAssetAdapter.ts',import.meta.url),'utf8');
 assert.match(face,/uploadPreparedDiceFace/);
 assert.match(face,/Published faces are retained/);
 assert.doesNotMatch(face,/supabase/);
});
