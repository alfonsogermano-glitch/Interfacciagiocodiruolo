import {readFileSync,writeFileSync} from 'node:fs';
let s=readFileSync('deploy/aruba/production/release-map-secret-dice-183.sh','utf8');
s=s.replaceAll('map-secret-dice-183','map-player-actions-184').replaceAll('MAP_SECRET_DICE_183','MAP_PLAYER_ACTIONS_184');
const oldIndex='OLD_INDEX=e3507a306686f4caa630f1256694f70a1a9c84353c4b569843ea67394029bea4\nNEW_INDEX=c0a47350642fa6f963c9ad9a18a0216040dad9654ecbe78c675c9eb3ac357a04';
const newIndex='OLD_INDEX=c0a47350642fa6f963c9ad9a18a0216040dad9654ecbe78c675c9eb3ac357a04\nNEW_INDEX=b2bdfd2755ea04d651808ad3b8b2611ef948d19a5ad150f8958adf6a538fcbef';
if(!s.includes(oldIndex))throw Error('old index block not found');
s=s.replace(oldIndex,newIndex);
const oldComment='# Frontend-only production update: player secret dice rolls are delivered only\n# to the GM over the verified live channel. No API or SQL restart.';
const newComment='# Frontend-only production update: complete verified player map actions and\n# live drag/cone previews with host relay, plus dice appearance persistence.\n# No API or SQL restart.';
if(!s.includes(oldComment))throw Error('old header comment not found');
s=s.replace(oldComment,newComment);
for(const token of ['map-secret-dice-183','MAP_SECRET_DICE_183'])
 if(s.includes(token))throw Error('release 184 contains '+token);
writeFileSync('deploy/aruba/production/release-map-player-actions-184.sh',s);
console.log('generated 184 release');
