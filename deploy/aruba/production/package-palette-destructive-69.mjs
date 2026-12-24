import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-palette-destructive-69');
if(existsSync(out))throw Error('bundle exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-personaggio-menu-hover-68/vtt/index.html'));
if(old!=='0328915a75fb6064ae9956921c7321130fc78d4fd8e52876d7e91cec54d919f9')throw Error('Baseline 68 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
const baseline=new Set(readdirSync('.local/hg-personaggio-menu-hover-68/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baseline.has(name));
const script=readFileSync('.local/hg-personaggio-menu-hover-68/release-personaggio-menu-hover-68.sh','utf8')
 .replaceAll('20261203-personaggio-menu-hover-68','20261203-palette-destructive-69')
 .replaceAll('personaggio-menu-hover-68','palette-destructive-69')
 .replaceAll('PERSONAGGIO_MENU_HOVER_68','PALETTE_DESTRUCTIVE_69')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-palette-destructive-69.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=['release-palette-destructive-69.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`PALETTE_DESTRUCTIVE_69_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
