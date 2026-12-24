import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-delete-red-65');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const old=sha(readFileSync('.local/hg-campaign-delete-64/vtt/index.html'));
if(old!=='1899c715c8111c26ee926d8f7932672dadf3ab64a519befd047ac330d5878f70')throw Error('Baseline 64 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('Missing index assets');
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
if(!renderer)throw Error('Missing renderer');
const baseline=new Set(readdirSync('.local/hg-campaign-delete-64/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baseline.has(name));
if(!assets.includes(main))throw Error('Main asset must be new');
const script=readFileSync('.local/hg-campaign-delete-64/release-campaign-delete-64.sh','utf8')
 .replaceAll('20261203-campaign-delete-64','20261203-campaign-delete-red-65')
 .replaceAll('campaign-delete-64','campaign-delete-red-65')
 .replaceAll('CAMPAIGN_DELETE_64','CAMPAIGN_DELETE_RED_65')
 .replace(/^OLD62=.*$/m,'OLD62='+old).replace(/^OLD63=.*$/m,'OLD63='+fresh)
 .replace(/hollowgate-api:campaign-delete-64/g,'hollowgate-api:campaign-delete-64')
 .replace('Coordinated release: SQL 054, campaign-delete API overlay, dialog UI.','Red delete menu item over live UI 64; no SQL/API changes.')
 .replace('SQL 054, API and dialog active; two-session acceptance required.','Red delete action; no SQL/API changes.');
// Simplify this UI-only release: remove API build/swap and clone section by
// reusing the audited frontend-only installer instead of the coordinated one.
const uiScript=readFileSync('.local/hg-campaign-precompilati-62/release-campaign-precompilati-62.sh','utf8')
 .replaceAll('20261203-campaign-precompilati-62','20261203-campaign-delete-red-65')
 .replaceAll('campaign-precompilati-62','campaign-delete-red-65')
 .replaceAll('CAMPAIGN_PRECOMPILATI_62','CAMPAIGN_DELETE_RED_65')
 .replace(/^OLD=.*$/m,'OLD='+old).replace(/^NEW=.*$/m,'NEW='+fresh)
 .replace('Direct campaign navigation and owner card menu over live UI 59; no SQL/API changes.','Red delete menu item over live UI 64; no SQL/API changes.');
void script;
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-delete-red-65.sh'),uiScript);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=['release-campaign-delete-red-65.sh','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CAMPAIGN_DELETE_RED_65_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
