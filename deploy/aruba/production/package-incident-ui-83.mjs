import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-incident-ui-83');
if(existsSync(out))throw Error('Release 83 already packaged');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const baseline='.local/hg-campaign-refresh-82';
const old=sha(readFileSync(`${baseline}/vtt/index.html`));
if(old!=='7f69bc1d62bce091e84caeba37e3abe30947d6093a4167de5d8e4bf0852d2d92')
 throw Error('Release 82 baseline changed');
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
const script=readFileSync(`${baseline}/release-campaign-refresh-82.sh`,'utf8')
 .replaceAll('20261204-campaign-refresh-82','20261204-incident-ui-83')
 .replaceAll('campaign-refresh-82','incident-ui-83')
 .replaceAll('CAMPAIGN_REFRESH_82','INCIDENT_UI_83')
 .replace(/^OLD=.*$/m,'OLD='+old)
 .replace(/^NEW=.*$/m,'NEW='+fresh)
 .replace(/^# Brighter hover.*$/m,'# Frontend-only incident guard and invite routing; no SQL/API changes.');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-incident-ui-83.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(`${assetDir}/${name}`,resolve(out,'vtt/assets',name));
const paths=['release-incident-ui-83.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>sha(readFileSync(resolve(out,path)))+'  '+path+'\n').join(''));
console.log(`INCIDENT_UI_83_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
