import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-menu-palette-70');
if(existsSync(out))throw Error('bundle exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-palette-destructive-69/vtt/index.html'));
if(old!=='923df60c9791c097ed11ca3d1c02aa9774c2958290c5f649e7420edcf076821a')throw Error('Baseline 69 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
const baseline=new Set(readdirSync('.local/hg-palette-destructive-69/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baseline.has(name));
const script=readFileSync('.local/hg-palette-destructive-69/release-palette-destructive-69.sh','utf8')
 .replaceAll('20261203-palette-destructive-69','20261203-menu-palette-70')
 .replaceAll('palette-destructive-69','menu-palette-70')
 .replaceAll('PALETTE_DESTRUCTIVE_69','MENU_PALETTE_70')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-menu-palette-70.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=['release-menu-palette-70.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`MENU_PALETTE_70_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
