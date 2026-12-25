import {readFileSync,writeFileSync} from 'node:fs';
let s=readFileSync('deploy/aruba/production/release-map-player-toolbar-181.sh','utf8');
s=s.replaceAll('map-player-toolbar-181','map-note-open-182').replaceAll('MAP_PLAYER_TOOLBAR_181','MAP_NOTE_OPEN_182');
s=s.replace('OLD_INDEX=f26781f9905a973ceac72b35066c8d23178fdbd47feca34a39e7c40cd0dd80f0\nNEW_INDEX=f428014eeebccfef5a66fab8057fb77de9a45fa6b53a56b49da1c9e53f5d6a9a',
 'OLD_INDEX=f428014eeebccfef5a66fab8057fb77de9a45fa6b53a56b49da1c9e53f5d6a9a\nNEW_INDEX=e3507a306686f4caa630f1256694f70a1a9c84353c4b569843ea67394029bea4');
s=s.replace(/# Frontend-only production update: activate the original map toolbar for the\n# verified player session and its allowed PDI\/history actions\. No API\/SQL restart\./,
 '# Frontend-only production fix: map PDI linked-note requests open the original\n# Notes panel. No API or SQL restart.');
for(const token of ['map-player-toolbar-181','MAP_PLAYER_TOOLBAR_181'])if(s.includes(token))throw Error('release 182 contains '+token);
writeFileSync('deploy/aruba/production/release-map-note-open-182.sh',s);
console.log('generated 182 release');
