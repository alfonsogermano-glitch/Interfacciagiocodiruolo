import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-character-parity-74');
if(existsSync(out))throw Error('bundle exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const baseline='.local/hg-danger-menu-73';
const old=sha(readFileSync(`${baseline}/vtt/index.html`));
if(old!=='f46cea0c6f6c0af030c901b657f91977c1d1b9526d388f437f1d018e64c27859')throw Error('Baseline 73 changed');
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
const script=readFileSync(`${baseline}/release-danger-menu-73.sh`,'utf8')
 .replaceAll('20261203-danger-menu-73','20261204-character-parity-74')
 .replaceAll('danger-menu-73','character-parity-74')
 .replaceAll('DANGER_MENU_73','CHARACTER_PARITY_74')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-character-parity-74.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(`${assetsDir}/${name}`,resolve(out,'vtt/assets',name));
const paths=['release-character-parity-74.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CHARACTER_PARITY_74_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
