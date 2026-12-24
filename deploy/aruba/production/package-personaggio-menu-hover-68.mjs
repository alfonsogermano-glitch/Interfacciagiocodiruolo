import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-personaggio-menu-hover-68');
if(existsSync(out))throw Error('bundle exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-delete-hover-67/vtt/index.html'));
if(old!=='30a27e97f860786d96288daf82df2147d51e71e3ea3d384c8fabbc144204351e')throw Error('Baseline 67 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
const baseline=new Set(readdirSync('.local/hg-delete-hover-67/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baseline.has(name));
const script=readFileSync('.local/hg-delete-hover-67/release-delete-hover-67.sh','utf8')
 .replaceAll('20261203-delete-hover-67','20261203-personaggio-menu-hover-68')
 .replaceAll('delete-hover-67','personaggio-menu-hover-68')
 .replaceAll('DELETE_HOVER_67','PERSONAGGIO_MENU_HOVER_68')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-personaggio-menu-hover-68.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=['release-personaggio-menu-hover-68.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`PERSONAGGIO_MENU_HOVER_68_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
