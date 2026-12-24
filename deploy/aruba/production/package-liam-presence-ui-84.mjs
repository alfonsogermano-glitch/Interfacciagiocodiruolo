import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-liam-presence-ui-84');
if(existsSync(out))throw Error('Release 84 already packaged');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const baseline='.local/hg-incident-ui-83';
const old=sha(readFileSync(`${baseline}/vtt/index.html`));
if(old!=='b17484cdb8de7bcd76b0ddcf850dd8498a1d2cdabde2a7ba2136095c9a4af9a3')throw Error('Release 83 baseline changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const entry=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
if(!entry)throw Error('Missing entry');
const assetDir='deploy/aruba/dist/vtt-pilot/assets';
const source=readFileSync(`${assetDir}/${entry}`,'utf8');
const renderer=readdirSync(assetDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&source.includes(name));
if(!renderer)throw Error('Missing renderer');
const previousAssets=new Set(readdirSync(`${baseline}/vtt/assets`));
const assets=[entry,renderer].filter(name=>!previousAssets.has(name));
const script=readFileSync(`${baseline}/release-incident-ui-83.sh`,'utf8')
 .replaceAll('20261204-incident-ui-83','20261204-liam-presence-ui-84')
 .replaceAll('incident-ui-83','liam-presence-ui-84')
 .replaceAll('INCIDENT_UI_83','LIAM_PRESENCE_UI_84')
 .replace(/^OLD=.*$/m,'OLD='+old)
 .replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-liam-presence-ui-84.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(`${assetDir}/${name}`,resolve(out,'vtt/assets',name));
const paths=['release-liam-presence-ui-84.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>sha(readFileSync(resolve(out,path)))+'  '+path+'\n').join(''));
console.log(`LIAM_PRESENCE_UI_84_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
