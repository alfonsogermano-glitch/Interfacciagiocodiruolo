import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-delete-63');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-campaign-precompilati-62/vtt/index.html'));
if(old!=='7c7e336d0e2e820d3dbf3b2187c46421b302db17e428167309c475a8a7db24a7')throw Error('Baseline 62 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('Missing index assets');
const renderer=readdirSync('deploy/aruba/dist/vtt-pilot/assets').find(name=>
 name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&readFileSync('deploy/aruba/dist/vtt-pilot/assets/'+main,'utf8').includes(name));
if(!renderer)throw Error('Missing renderer');
const script=readFileSync('.local/hg-campaign-precompilati-62/release-campaign-precompilati-62.sh','utf8')
 .replaceAll('20261203-campaign-precompilati-62','20261203-campaign-delete-63')
 .replaceAll('campaign-precompilati-62','campaign-delete-63')
 .replaceAll('CAMPAIGN_PRECOMPILATI_62','CAMPAIGN_DELETE_63')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh)
 .replace('no SQL/API changes.','dialog only; deletion remains disabled until API/SQL are deployed.');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-delete-63.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of [main,renderer,css])copyFileSync('deploy/aruba/dist/vtt-pilot/assets/'+name,resolve(out,'vtt/assets',name));
const paths=['release-campaign-delete-63.sh','vtt/index.html',...[main,renderer,css].map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CAMPAIGN_DELETE_63_BUNDLE_READY old=${old} new=${fresh}`);
