import {readFileSync,writeFileSync} from 'node:fs';
let s=readFileSync('deploy/aruba/production/release-map-dialog-179.sh','utf8');
s=s.replaceAll('map-dialog-179','map-scene-back-180').replaceAll('MAP_DIALOG_179','MAP_SCENE_BACK_180');
s=s.replace('OLD_INDEX=d7731648a0848b5ceb8d7aa461aca54a526cbcece1b885680277d80df3fc1193\nNEW_INDEX=d7731648a0848b5ceb8d7aa461aca54a526cbcece1b885680277d80df3fc1193',
 'OLD_INDEX=d7731648a0848b5ceb8d7aa461aca54a526cbcece1b885680277d80df3fc1193\nNEW_INDEX=f26781f9905a973ceac72b35066c8d23178fdbd47feca34a39e7c40cd0dd80f0');
s=s.replace(/# Frontend-only production update: styled in-app map upload dialog with drag\n# and drop, plus the 178 map preview\/remove\/save fixes\. No API or SQL restart\./,
 '# Frontend-only production fix: normalize migrated Scene read models and add\n# the Gestione campagna back-to-campaign button. No API or SQL restart.');
for(const token of ['map-dialog-179','MAP_DIALOG_179'])if(s.includes(token))throw Error('release 180 contains '+token);
writeFileSync('deploy/aruba/production/release-map-scene-back-180.sh',s);
console.log('generated 180 release');
