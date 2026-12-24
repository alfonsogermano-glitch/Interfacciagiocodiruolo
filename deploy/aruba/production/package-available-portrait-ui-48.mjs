import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-available-portrait-ui-48');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const before=readFileSync('.local/hg-release-confirmation-ui-47/vtt/index.html');
const old=sha(before);
if(old!=='9b793d3f85aa14f38bd71a120ba571f0645cd5e39e7a57a2ecd62f8351d3ed47')
 throw Error('Frozen 47 baseline changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
if(!main)throw Error('No VTT index JS');
const assetNames=readdirSync('deploy/aruba/dist/vtt-pilot/assets');
const renderer=assetNames.find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync('deploy/aruba/dist/vtt-pilot/assets/'+main,'utf8').includes(name));
if(!renderer)throw Error('No referenced dice renderer');
const original=readFileSync('.local/hg-player-sheets-layout-39b/release-player-sheets-layout-39b.sh','utf8');
let script=original.replaceAll('20261201-player-sheets-layout-39b','20261202-available-portrait-ui-48')
 .replaceAll('hg-player-sheets-layout-39b','hg-available-portrait-ui-48')
 .replaceAll('release-player-sheets-layout-39b.sh','release-available-portrait-ui-48.sh')
 .replaceAll('.player-sheets-layout-39b.','.available-portrait-ui-48.')
 .replaceAll('PLAYER_SHEETS_LAYOUT_39_','AVAILABLE_PORTRAIT_UI_48_')
 .replaceAll('37a7090dafe06460f97807453cb322ea99c340829102b305b49fc3493841089b',old)
 .replaceAll('ddb5d71aedc2c8b011c88a87e26f752520d3a0e63075e7d51d5b0b2bc12f3c41',fresh)
 .replace('Frontend layout correction over 38c; preserves SQL/API/privacy.',
  'Align available character rows with portrait and name on API 46; no SQL/API changes.');
script=script.split('\n').map(line=>line.includes("die 'API not ready'")?
 `  [[ $(docker inspect -f '{{.Config.Image}}' hollowgate-production-private-aruba-api-1) == hollowgate-api:multiple-claims-46 ]] || die 'API is not 46'\n${line}`:line).join('\n');
if(!script.includes("API is not 46")||script.includes('39b'))throw Error('Stale template marker');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-available-portrait-ui-48.sh'),script.replace(/\r\n/g,'\n'));
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of [main,renderer])copyFileSync('deploy/aruba/dist/vtt-pilot/assets/'+name,resolve(out,'vtt/assets',name));
const paths=['release-available-portrait-ui-48.sh','vtt/index.html',...([main,renderer].map(name=>'vtt/assets/'+name))];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`AVAILABLE_PORTRAIT_UI_48_BUNDLE_READY old=${old} new=${fresh} assets=${main},${renderer}`);
