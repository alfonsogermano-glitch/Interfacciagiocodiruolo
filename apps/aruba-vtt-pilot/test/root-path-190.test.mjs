import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('session right rail receives onOpenNotes before mounting Notes handlers',()=>{
 const rail=read('../src/ArubaSessionRightRail.tsx');
 assert.match(rail,/activePanel,onToggleChat,onToggleNotes,onOpenNotes,onToggleCharacters/);
 assert.match(rail,/\[notesEnabled,onOpenNotes\]/);
});

test('login and OAuth completion return to the bare domain instead of /vtt/',()=>{
 const auth=read('../../aruba-auth-web/app.mjs');
 assert.match(auth,/if\(oauthResult==='complete'\)window\.location\.replace\('\/'\);/);
 assert.match(auth,/forms\.login\.reset\(\);\n  window\.location\.assign\('\/'\);/);
 assert.doesNotMatch(auth,/window\.location\.(?:assign|replace)\('\/vtt\/'\)/);
});

test('bare-domain shell clears an expired cookie before returning to landing',()=>{
 const main=read('../src/main.tsx');
 assert.match(main,/status\.state!=='unauthorized'/);
 assert.match(main,/fetch\('\/auth\/logout',\{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error'\}\)/);
 assert.match(main,/window\.location\.replace\('\/'\)/);
});

test('edge candidate serves the app at / only with a session cookie and redirects /vtt to /',()=>{
 const caddy=read('../../../deploy/aruba/production/Caddyfile-parity-190.candidate');
 assert.match(caddy,/@authenticatedRoot \{[\s\S]*?path \/[\s\S]*?header Cookie \*__Host-hg_session=\*[\s\S]*?\}/);
 assert.match(caddy,/handle @authenticatedRoot \{[\s\S]*?root \* \/srv\/vtt-pilot[\s\S]*?rewrite \* \/index\.html/);
 assert.match(caddy,/@landingRoot \{[\s\S]*?path \/[\s\S]*?not header Cookie \*__Host-hg_session=\*[\s\S]*?\}/);
 assert.match(caddy,/@publicAuthPages path \/login \/forgot-password/);
 assert.match(caddy,/@legacyFrontendEntry path \/vtt \/vtt\/ \/vtt\/index\.html[\s\S]*?redir \* \/ 308/);
 assert.doesNotMatch(caddy,/@publicAuthPages path \/ \/login/);
});
