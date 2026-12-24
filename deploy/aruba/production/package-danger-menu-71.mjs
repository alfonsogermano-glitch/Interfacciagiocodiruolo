import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-danger-menu-71');
if(existsSync(out))throw Error('bundle exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-menu-palette-70/vtt/index.html'));
if(old!=='8fc7d08a2c53df6baded25d3055abed3bb38341d0dcb7a5f2c477f39141e3f0d')throw Error('Baseline 70 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
const baseline=new Set(readdirSync('.local/hg-menu-palette-70/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baseline.has(name));
const script=readFileSync('.local/hg-menu-palette-70/release-menu-palette-70.sh','utf8')
 .replaceAll('20261203-menu-palette-70','20261203-danger-menu-71')
 .replaceAll('menu-palette-70','danger-menu-71')
 .replaceAll('MENU_PALETTE_70','DANGER_MENU_71')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-danger-menu-71.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=['release-danger-menu-71.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`DANGER_MENU_71_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
