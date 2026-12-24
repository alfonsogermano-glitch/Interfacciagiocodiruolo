import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-precompilati-62');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-campaign-menu-61/vtt/index.html'));
if(old!=='a683085b17e9d486057d4720676fa6ab65186dead51daa41656a83f6f8b6ca63')throw Error('Baseline 61 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('Missing index assets');
const renderer=readdirSync('deploy/aruba/dist/vtt-pilot/assets').find(name=>
 name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&readFileSync('deploy/aruba/dist/vtt-pilot/assets/'+main,'utf8').includes(name));
if(!renderer)throw Error('Missing renderer');
const script=readFileSync('.local/hg-campaign-menu-61/release-campaign-menu-61.sh','utf8')
 .replaceAll('campaign-menu-61','campaign-precompilati-62')
 .replaceAll('CAMPAIGN_MENU_61','CAMPAIGN_PRECOMPILATI_62')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-precompilati-62.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of [main,renderer,css])copyFileSync('deploy/aruba/dist/vtt-pilot/assets/'+name,resolve(out,'vtt/assets',name));
const paths=['release-campaign-precompilati-62.sh','vtt/index.html',...[main,renderer,css].map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CAMPAIGN_PRECOMPILATI_62_BUNDLE_READY old=${old} new=${fresh}`);
