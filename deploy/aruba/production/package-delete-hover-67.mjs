import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-delete-hover-67');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-campaign-delete-red-66/vtt/index.html'));
if(old!=='6a9e5b2da3ee6b55194f5f9f2a40e81640d2823a004f5d34833fa269f177524f')throw Error('Baseline 66 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('Missing index assets');
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
if(!renderer)throw Error('Missing renderer');
const baseline=new Set(readdirSync('.local/hg-campaign-delete-red-66/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baseline.has(name));
if(!assets.includes(main))throw Error('Main asset must be new');
const script=readFileSync('.local/hg-campaign-delete-red-66/release-campaign-delete-red-66.sh','utf8')
 .replaceAll('20261203-campaign-delete-red-66','20261203-delete-hover-67')
 .replaceAll('campaign-delete-red-66','delete-hover-67')
 .replaceAll('CAMPAIGN_DELETE_RED_66','DELETE_HOVER_67')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh)
 .replace('Strong red delete menu item over live UI 65','Brighter hover on delete labels; no SQL/API changes.');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-delete-hover-67.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=['release-delete-hover-67.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`DELETE_HOVER_67_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
