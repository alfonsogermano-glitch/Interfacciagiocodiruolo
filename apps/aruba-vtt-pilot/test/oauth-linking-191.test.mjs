import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('account profile exposes explicit OAuth linking through the authenticated API',()=>{
 const profile=read('../src/ArubaAccountProfile.tsx');
 assert.match(profile,/fetch\('\/auth\/oauth\/providers',\{credentials:'same-origin',cache:'no-store'\}\)/);
 assert.match(profile,/fetch\(`\/auth\/oauth\/\$\{provider\}\/start\?link=1`,/);
 assert.match(profile,/method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error'/);
 assert.match(profile,/provider==='google'\?'accounts\.google\.com':'discord\.com'/);
 assert.match(profile,/Collega Google/);
 assert.match(profile,/Collega Discord/);
});

test('failed social login explains the explicit linking path without auto-linking',()=>{
 const auth=read('../../aruba-auth-web/app.mjs');
 assert.match(auth,/oauthResult==='failed'\)notify\('Accesso social non completato\. Se l/);
 assert.match(auth,/già registrata su Hollowgate, accedi con email e password e collega Google o Discord da Impostazioni > Profilo; poi riprova\./);
 assert.doesNotMatch(auth,/window\.location\.(?:assign|replace)\('\/vtt\/'\)/);
});
