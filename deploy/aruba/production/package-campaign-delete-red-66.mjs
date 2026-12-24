import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-delete-red-66');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-campaign-delete-red-65/vtt/index.html'));
if(old!=='32851f294558757a936a2bb67e430718b4bae7dd63a7dd5769e7773992e8d53a')throw Error('Baseline 65 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('Missing index assets');
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
if(!renderer)throw Error('Missing renderer');
const baseline=new Set(readdirSync('.local/hg-campaign-delete-red-65/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baseline.has(name));
if(!assets.includes(main))throw Error('Main asset must be new');
const script=readFileSync('.local/hg-campaign-delete-red-65/release-campaign-delete-red-65.sh','utf8')
 .replaceAll('20261203-campaign-delete-red-65','20261203-campaign-delete-red-66')
 .replaceAll('campaign-delete-red-65','campaign-delete-red-66')
 .replaceAll('CAMPAIGN_DELETE_RED_65','CAMPAIGN_DELETE_RED_66')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh)
 .replace('hollowgate-api:campaign-delete-64','hollowgate-api:campaign-delete-64')
 .replace('Red delete menu item over live UI 64','Strong red delete menu item over live UI 65');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-delete-red-66.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=['release-campaign-delete-red-66.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CAMPAIGN_DELETE_RED_66_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
