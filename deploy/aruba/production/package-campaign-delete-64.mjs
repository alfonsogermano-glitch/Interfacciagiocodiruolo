import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-delete-64');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const base=resolve('.local/hg-campaign-precompilati-62');
const old=sha(readFileSync(base+'/vtt/index.html'));
if(old!=='7c7e336d0e2e820d3dbf3b2187c46421b302db17e428167309c475a8a7db24a7')throw Error('Baseline 62 changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const fresh=sha(index);
const main=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/)?.[1];
const css=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.css)/)?.[1];
if(!main||!css)throw Error('Missing index assets');
const assetsDir='deploy/aruba/dist/vtt-pilot/assets';
const renderer=readdirSync(assetsDir).find(name=>name.startsWith('dice3dRenderer-')&&name.endsWith('.js')&&
 readFileSync(assetsDir+'/'+main,'utf8').includes(name));
if(!renderer)throw Error('Missing renderer');
const baselineAssets=new Set(readdirSync(base+'/vtt/assets'));
const assets=[main,renderer,css].filter(name=>!baselineAssets.has(name));
if(!assets.includes(main))throw Error('Main asset must be new');
const source=[
 ['deploy/aruba/production/release-campaign-delete-64.sh','release-campaign-delete-64.sh'],
 ['deploy/aruba/sql/054_vtt_delete_owned_campaign.sql','054_vtt_delete_owned_campaign.sql'],
 ['apps/aruba-api/src/auth-http.mjs','api-overlay/src/auth-http.mjs'],
 ['apps/aruba-api/src/campaign-service.mjs','api-overlay/src/campaign-service.mjs'],
 ['apps/aruba-api/src/index.mjs','api-overlay/src/index.mjs'],
];
for(const [from] of source)if(!existsSync(from))throw Error('Missing '+from);
mkdirSync(resolve(out,'api-overlay/src'),{recursive:true});
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
for(const [from,to] of source)copyFileSync(from,resolve(out,to));
writeFileSync(resolve(out,'api-overlay/Dockerfile'),`ARG HG_BASE_IMAGE
FROM \${HG_BASE_IMAGE}
COPY --chmod=0644 src/auth-http.mjs /app/src/auth-http.mjs
COPY --chmod=0644 src/campaign-service.mjs /app/src/campaign-service.mjs
COPY --chmod=0644 src/index.mjs /app/src/index.mjs
`);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const name of assets)copyFileSync(assetsDir+'/'+name,resolve(out,'vtt/assets',name));
const paths=[...source.map(([,to])=>to),'api-overlay/Dockerfile','vtt/index.html',...assets.map(name=>'vtt/assets/'+name)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`CAMPAIGN_DELETE_64_BUNDLE_READY old=${old} new=${fresh} assets=${assets.join(',')}`);
