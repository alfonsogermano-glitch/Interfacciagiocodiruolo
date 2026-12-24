import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-multiple-claims-46');
if(existsSync(out))throw Error('Immutable bundle already exists');
const sha=b=>createHash('sha256').update(b).digest('hex');
const before=readFileSync('.local/hg-player-available-ui-45/vtt/index.html');
if(sha(before)!=='f569c930cdd3f52fc82202e05e0deea9f1886c18f8be6ab11a5169fab0fb7333')
 throw Error('Frozen 45 baseline changed');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
const match=index.toString().match(/\/vtt\/assets\/(index-[^"]+\.js)/);
if(!match)throw Error('No VTT index JS');
const baseline=new Set(readdirSync('.local/hg-player-available-ui-45/vtt/assets'));
const files=readdirSync('deploy/aruba/dist/vtt-pilot/assets');
const assets=[match[1],...files.filter(f=>f.startsWith('dice3dRenderer-')&&f.endsWith('.js')&&
 readFileSync('deploy/aruba/dist/vtt-pilot/assets/'+match[1],'utf8').includes(f))];
if(assets.length!==2||assets.some(f=>baseline.has(f)))throw Error('Unexpected UI asset delta');
mkdirSync(resolve(out,'api-overlay/src'),{recursive:true});
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
const source=[
 ['deploy/aruba/production/release-multiple-claims-46.sh','release-multiple-claims-46.sh'],
 ['deploy/aruba/sql/053_vtt_multiple_player_claims.sql','053_vtt_multiple_player_claims.sql'],
 ['apps/aruba-api/src/auth-http.mjs','api-overlay/src/auth-http.mjs'],
 ['apps/aruba-api/src/character-claim-service.mjs','api-overlay/src/character-claim-service.mjs'],
];
for(const [from,to] of source)copyFileSync(from,resolve(out,to));
writeFileSync(resolve(out,'api-overlay/Dockerfile'),`ARG HG_BASE_IMAGE
FROM \${HG_BASE_IMAGE}
COPY --chmod=0644 src/auth-http.mjs /app/src/auth-http.mjs
COPY --chmod=0644 src/character-claim-service.mjs /app/src/character-claim-service.mjs
`);
writeFileSync(resolve(out,'vtt/index.html'),index);
for(const f of assets)copyFileSync('deploy/aruba/dist/vtt-pilot/assets/'+f,resolve(out,'vtt/assets',f));
const paths=[...source.map(([,to])=>to),'api-overlay/Dockerfile','vtt/index.html',...assets.map(f=>'vtt/assets/'+f)];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>
 sha(readFileSync(resolve(out,p)))+'  '+p+'\n').join(''));
console.log(`MULTIPLE_CLAIMS_46_BUNDLE_READY old=${sha(before)} new=${sha(index)} assets=${assets.join(',')}`);
