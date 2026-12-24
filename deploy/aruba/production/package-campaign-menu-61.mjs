import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-menu-61');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-campaign-navigation-60/vtt/index.html'));
if(old!=='5536072fe12448ec9ed3decf6eb2ccca641c9c1a17f7a743f47a2ae05e7e0f69')throw Error('Baseline 60 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('Missing index assets');
const renderer=readdirSync('deploy/aruba/dist/vtt-pilot/assets').find(name=>
 name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&readFileSync('deploy/aruba/dist/vtt-pilot/assets/'+main,'utf8').includes(name));
if(!renderer)throw Error('Missing renderer');
// Reuse the audited atomic frontend-only installer, with a new immutable ID.
const script=readFileSync('deploy/aruba/production/release-campaign-navigation-60.sh','utf8')
 .replaceAll('campaign-navigation-60','campaign-menu-61')
 .replaceAll('CAMPAIGN_NAVIGATION_60','CAMPAIGN_MENU_61')
 .replaceAll('@OLD@',old).replaceAll('@NEW@',fresh).replace(/\r\n/g,'\n');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-menu-61.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of [main,renderer,css])copyFileSync('deploy/aruba/dist/vtt-pilot/assets/'+name,resolve(out,'vtt/assets',name));
const paths=['release-campaign-menu-61.sh','vtt/index.html',...[main,renderer,css].map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CAMPAIGN_MENU_61_BUNDLE_READY old=${old} new=${fresh}`);
