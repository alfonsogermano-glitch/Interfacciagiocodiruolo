import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-campaign-refresh-82');
if(existsSync(out))throw Error('Release 82 already packaged');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const baseline='.local/hg-character-groups-81';
const old=sha(readFileSync(`${baseline}/vtt/index.html`));
if(old!=='560ae4c46077cc653d8159167a28941bd76f9dc430975f0653f5271dc298ea9d')
 throw Error('Release 81 baseline changed');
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
const script=readFileSync(`${baseline}/release-character-groups-81.sh`,'utf8')
 .replaceAll('20261204-character-groups-81','20261204-campaign-refresh-82')
 .replaceAll('character-groups-81','campaign-refresh-82')
 .replaceAll('CHARACTER_GROUPS_81','CAMPAIGN_REFRESH_82')
 .replace(/^OLD=.*$/m,'OLD='+old)
 .replace(/^NEW=.*$/m,'NEW='+fresh)
 .replace(/^# Frontend-only.*$/m,'# Frontend-only campaign snapshot refresh; no SQL/API changes.');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-refresh-82.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(`${assetDir}/${name}`,resolve(out,'vtt/assets',name));
const paths=['release-campaign-refresh-82.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>sha(readFileSync(resolve(out,path)))+'  '+path+'\n').join(''));
console.log(`CAMPAIGN_REFRESH_82_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
