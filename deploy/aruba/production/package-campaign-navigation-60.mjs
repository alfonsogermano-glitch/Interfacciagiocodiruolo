import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-navigation-60');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const before=readFileSync('.local/hg-campaign-list-presence-59/vtt/index.html');
const old=sha(before);
if(old!=='830ea42712810ce295045b2f47bc3e0cc123d3c4d051ff49c32a5b36ae0bf791')
 throw Error('Frozen 59 baseline changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('No VTT index JS or CSS');
const assetNames=readdirSync('deploy/aruba/dist/vtt-pilot/assets');
const renderer=assetNames.find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync('deploy/aruba/dist/vtt-pilot/assets/'+main,'utf8').includes(name));
if(!renderer)throw Error('No referenced dice renderer');
let script=readFileSync('deploy/aruba/production/release-campaign-navigation-60.sh','utf8')
 .replaceAll('@OLD@',old).replaceAll('@NEW@',fresh).replace(/\r\n/g,'\n');
if(script.includes('@OLD@')||script.includes('@NEW@'))throw Error('Unresolved release placeholder');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-navigation-60.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of [main,renderer,css])copyFileSync('deploy/aruba/dist/vtt-pilot/assets/'+name,resolve(out,'vtt/assets',name));
const paths=['release-campaign-navigation-60.sh','vtt/index.html',...([main,renderer,css].map(name=>'vtt/assets/'+name))];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CAMPAIGN_NAVIGATION_60_BUNDLE_READY old=${old} new=${fresh} assets=${main},${renderer},${css}`);
