import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-character-groups-81');
if(existsSync(out))throw Error('Release 81 already packaged');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const baseline='.local/hg-claims-multipg-80';
const old=sha(readFileSync(`${baseline}/vtt/index.html`));
if(old!=='e1844494f315537a527d541975d9f6063a9e990295f1667760a6a6f96c336eef')
 throw Error('Release 80 baseline changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const entry=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
if(!entry)throw Error('Missing entry');
const assetDir='deploy/aruba/dist/vtt-pilot/assets';
const source=readFileSync(`${assetDir}/${entry}`,'utf8');
const renderer=readdirSync(assetDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&source.includes(name));
if(!renderer)throw Error('Missing referenced renderer');
const previousAssets=new Set(readdirSync(`${baseline}/vtt/assets`));
const assets=[entry,renderer].filter(name=>!previousAssets.has(name));
const script=readFileSync(`${baseline}/release-claims-multipg-80.sh`,'utf8')
 .replaceAll('20261204-claims-multipg-80','20261204-character-groups-81')
 .replaceAll('claims-multipg-80','character-groups-81')
 .replaceAll('CLAIMS_MULTIPG_80','CHARACTER_GROUPS_81')
 .replace(/^OLD=.*$/m,'OLD='+old)
 .replace(/^NEW=.*$/m,'NEW='+fresh)
 .replace(/^# Brighter hover.*$/m,'# Frontend-only character grouping; no SQL/API changes.');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-character-groups-81.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(`${assetDir}/${name}`,resolve(out,'vtt/assets',name));
const paths=['release-character-groups-81.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>sha(readFileSync(resolve(out,path)))+'  '+path+'\n').join(''));
console.log(`CHARACTER_GROUPS_81_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
