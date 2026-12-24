import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-premades-label-79');
if(existsSync(out))throw Error('bundle exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const baseline='.local/hg-premades-visibility-78';
const old=sha(readFileSync(`${baseline}/vtt/index.html`));
if(old!=='ded11f9b1330002bd2e9bc85530e1f969b6d4e157d5334e352af5126f8a5354f')throw Error('Baseline 78 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('Missing entrypoints');
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(`${assetsDir}/${main}`,'utf8').includes(name));
if(!renderer)throw Error('Missing renderer');
const baselineAssets=new Set(readdirSync(`${baseline}/vtt/assets`));
const assets=[main,renderer,css].filter(name=>!baselineAssets.has(name));
const script=readFileSync(`${baseline}/release-premades-visibility-78.sh`,'utf8')
 .replaceAll('20261204-premades-visibility-78','20261204-premades-label-79')
 .replaceAll('premades-visibility-78','premades-label-79')
 .replaceAll('PREMADES_VISIBILITY_78','PREMADES_LABEL_79')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-premades-label-79.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(`${assetsDir}/${name}`,resolve(out,'vtt/assets',name));
const paths=['release-premades-label-79.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`PREMADES_LABEL_79_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
