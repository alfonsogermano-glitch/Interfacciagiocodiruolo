import {readFileSync,writeFileSync} from 'node:fs';
let s=readFileSync('deploy/aruba/production/release-map-scene-back-180.sh','utf8');
s=s.replaceAll('map-scene-back-180','map-player-toolbar-181').replaceAll('MAP_SCENE_BACK_180','MAP_PLAYER_TOOLBAR_181');
s=s.replace('OLD_INDEX=d7731648a0848b5ceb8d7aa461aca54a526cbcece1b885680277d80df3fc1193\nNEW_INDEX=f26781f9905a973ceac72b35066c8d23178fdbd47feca34a39e7c40cd0dd80f0',
 'OLD_INDEX=f26781f9905a973ceac72b35066c8d23178fdbd47feca34a39e7c40cd0dd80f0\nNEW_INDEX=f428014eeebccfef5a66fab8057fb77de9a45fa6b53a56b49da1c9e53f5d6a9a');
s=s.replace(/# Frontend-only production fix: normalize migrated Scene read models and add\n# the Gestione campagna back-to-campaign button\. No API or SQL restart\./,
 '# Frontend-only production update: activate the original map toolbar for the\n# verified player session and its allowed PDI/history actions. No API/SQL restart.');
for(const token of ['map-scene-back-180','MAP_SCENE_BACK_180'])if(s.includes(token))throw Error('release 181 contains '+token);
writeFileSync('deploy/aruba/production/release-map-player-toolbar-181.sh',s);
console.log('generated 181 release');
