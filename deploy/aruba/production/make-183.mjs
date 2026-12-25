import {readFileSync,writeFileSync} from 'node:fs';
let s=readFileSync('deploy/aruba/production/release-map-note-open-182.sh','utf8');
s=s.replaceAll('map-note-open-182','map-secret-dice-183').replaceAll('MAP_NOTE_OPEN_182','MAP_SECRET_DICE_183');
const oldIndex='OLD_INDEX=f428014eeebccfef5a66fab8057fb77de9a45fa6b53a56b49da1c9e53f5d6a9a\nNEW_INDEX=e3507a306686f4caa630f1256694f70a1a9c84353c4b569843ea67394029bea4';
const newIndex='OLD_INDEX=e3507a306686f4caa630f1256694f70a1a9c84353c4b569843ea67394029bea4\nNEW_INDEX=c0a47350642fa6f963c9ad9a18a0216040dad9654ecbe78c675c9eb3ac357a04';
if(!s.includes(oldIndex))throw Error('old index block not found');
s=s.replace(oldIndex,newIndex);
const oldComment='# Frontend-only production fix: map PDI linked-note requests open the original\n# Notes panel. No API or SQL restart.';
const newComment='# Frontend-only production update: player secret dice rolls are delivered only\n# to the GM over the verified live channel. No API or SQL restart.';
if(!s.includes(oldComment))throw Error('old header comment not found');
s=s.replace(oldComment,newComment);
for(const token of ['map-note-open-182','MAP_NOTE_OPEN_182'])
 if(s.includes(token))throw Error('release 183 contains '+token);
writeFileSync('deploy/aruba/production/release-map-secret-dice-183.sh',s);
console.log('generated 183 release');
