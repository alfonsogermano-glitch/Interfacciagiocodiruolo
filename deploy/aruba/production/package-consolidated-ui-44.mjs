import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-consolidated-ui-44');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const oldIndex=readFileSync('.local/hg-personal-flow-42b/vtt/index.html');
const newIndex=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const old=sha(oldIndex),fresh=sha(newIndex);
if(old!=='a930e6cb6845924c6ec66969391b1dd9eba60f6aa371fa1da4f1ca4a5f91a9a3')
 throw Error('Frozen 42b UI baseline mismatch');
const original=readFileSync('.local/hg-player-sheets-layout-39b/release-player-sheets-layout-39b.sh','utf8');
let script=original.replaceAll('20261201-player-sheets-layout-39b','20261202-consolidated-ui-44')
 .replaceAll('hg-player-sheets-layout-39b','hg-consolidated-ui-44')
 .replaceAll('release-player-sheets-layout-39b.sh','release-consolidated-ui-44.sh')
 .replaceAll('.player-sheets-layout-39b.','.consolidated-ui-44.')
 .replaceAll('PLAYER_SHEETS_LAYOUT_39_','CONSOLIDATED_UI_44_')
 .replaceAll('37a7090dafe06460f97807453cb322ea99c340829102b305b49fc3493841089b',old)
 .replaceAll('ddb5d71aedc2c8b011c88a87e26f752520d3a0e63075e7d51d5b0b2bc12f3c41',fresh)
 .replace('Frontend layout correction over 38c; preserves SQL/API/privacy.',
  'Consolidated frontend on verified 43d API and 42b UI; no SQL/API changes.')
 .replace('Two-session acceptance still required; no API, SQL or flag changes.',
  'GM and player acceptance after reload still required; API/SQL/flags untouched.');
if(script.includes('39b')||script.includes('PLAYER_SHEETS_LAYOUT_39'))throw Error('Stale template marker');
script=script.split('\n').map(line=>line.includes("die 'API not ready'")?
 `  [[ $(docker inspect -f '{{.Image}}' hollowgate-production-private-aruba-api-1) == sha256:cf0aba38451c6abb6ffafcf575e8c74b700c5c686200753676d14f8bd359898f ]] || die 'API is not verified 43d'
${line}`:line).join('\n');
if(!script.includes("API is not verified 43d"))throw Error('Missing API baseline gate');
const assets=['index-Bq9s9exn.js','dice3dRenderer-qIiG5WTe.js'];
const baseFiles=new Set((await import('node:fs')).readdirSync('.local/hg-personal-flow-42b/vtt/assets'));
const nextFiles=(await import('node:fs')).readdirSync('deploy/aruba/dist/vtt-pilot/assets');
const added=nextFiles.filter(f=>!baseFiles.has(f));
if(added.sort().join(',')!==assets.sort().join(','))throw Error('Unexpected build asset delta: '+added);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-consolidated-ui-44.sh'),script.replace(/\r\n/g,'\n'));
writeFileSync(resolve(out,'vtt/index.html'),newIndex);
for(const name of assets)copyFileSync('deploy/aruba/dist/vtt-pilot/assets/'+name,resolve(out,'vtt/assets',name));
const paths=['release-consolidated-ui-44.sh','vtt/index.html',...assets.map(f=>'vtt/assets/'+f)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>
 sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CONSOLIDATED_UI_44_BUNDLE_READY old=${old} new=${fresh} assets=${assets.length}`);
