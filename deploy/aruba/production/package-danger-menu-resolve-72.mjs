import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-danger-menu-resolve-72');
if(existsSync(out))throw Error('bundle exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-danger-menu-71/vtt/index.html'));
if(old!=='53b3810013593ab7f1f7a7b450ffbf61b58084ec3d1539b07a8a50020968a6c0')throw Error('Baseline 71 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
const baseline=new Set(readdirSync('.local/hg-danger-menu-71/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baseline.has(name));
const script=readFileSync('.local/hg-danger-menu-71/release-danger-menu-71.sh','utf8')
 .replaceAll('20261203-danger-menu-71','20261203-danger-menu-resolve-72')
 .replaceAll('danger-menu-71','danger-menu-resolve-72')
 .replaceAll('DANGER_MENU_71','DANGER_MENU_RESOLVE_72')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-danger-menu-resolve-72.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=['release-danger-menu-resolve-72.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`DANGER_MENU_RESOLVE_72_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
