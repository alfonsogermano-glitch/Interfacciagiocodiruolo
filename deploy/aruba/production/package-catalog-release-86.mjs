import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-catalog-release-86');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-catalog-rehearsal-86',out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const write=(path,data)=>{
 mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);
 if(!paths.includes(path))paths.push(path);
};
const modules=['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus','catalog-event-stream','catalog-event-http'];
for(const name of modules)write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('058_vtt_catalog_change_events.sql',readFileSync('deploy/aruba/sql/058_vtt_catalog_change_events.sql'));
write('catalog-http.mjs',readFileSync('deploy/aruba/qa/catalog86-clone-http.mjs'));
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
write('vtt/index.html',index);
for(const name of readdirSync('deploy/aruba/dist/vtt-pilot/assets'))
 write(`vtt/assets/${name}`,readFileSync(`deploy/aruba/dist/vtt-pilot/assets/${name}`));
const baselineIndex=sha(readFileSync('.local/hg-realtime-release-85/vtt/index.html'));
if(baselineIndex!=='437be8cd578ce10261032c70f9209b17ddd0583d4152417d0acc9d6206fb5136')
 throw Error('UI85 baseline changed');
let script=readFileSync('deploy/aruba/production/release-realtime-85.sh','utf8');
const replace=(before,after)=>{
 if(!script.includes(before))throw Error('Release contract changed: '+before);
 script=script.replace(before,()=>after);
};
replace('OLD=6239dddf0aadaaebf6d4ffe8357f3210436c610fc4cd57e490ce0f2990a93b36',`OLD=${baselineIndex}`);
replace('NEW=REPLACE_CANDIDATE_INDEX',`NEW=${sha(index)}`);
replace('EXPECTED=sha256:93e85d590837ea6381ca9be577e81cc0b60df35dc20ff792de404e66bedec69c',
 '[[ $(docker inspect -f \'{{.Config.Image}}\' "$API") == hollowgate-api:realtime-85 ]] || { echo \'API baseline changed\';exit 1; }\nEXPECTED=$(docker inspect -f \'{{.Image}}\' "$API")');
replace('IMAGE=hollowgate-api:realtime-85','IMAGE=hollowgate-api:catalog-realtime-86');
replace('BASELINE=hollowgate-api:realtime-85-baseline','BASELINE=hollowgate-api:catalog-realtime-86-baseline');
replace('BACKUP=/opt/hollowgate/backups/20261206-realtime-85','BACKUP=/opt/hollowgate/backups/20261206-catalog-realtime-86');
replace("notify_campaign_change()","notify_catalog_change()");
replace('bash "$ROOT/rehearse-realtime-proxy-85.sh" --rehearse','bash "$ROOT/rehearse-catalog-86.sh" --rehearse');
replace('for module in index auth-http campaign-chat-service chat-presence campaign-change-bus;do',
 `for module in ${modules.join(' ')};do`);
replace('"$ROOT/057_vtt_campaign_change_events.sql"','"$ROOT/058_vtt_catalog_change_events.sql"');
replace('SQL 057','SQL 058');
replace('Live two-session visual acceptance remains required; separate chat/dice polling is unchanged.',
 'Live two-session catalog acceptance remains required; editors defer list updates until closed.');
replace('[[ $code == 401 ]] || die "Public stream boundary differs: $code"',
 `[[ $code == 401 ]] || die "Public stream boundary differs: $code"
code=$(curl -sS -o "$BACKUP/unauthenticated-catalog.json" -w '%{http_code}' --max-time 15 "$BASE/vtt/catalog/events")
[[ $code == 401 ]] || die "Public catalog boundary differs: $code"`);
// Verify the baseline by immutable source hashes as well as the image tag.
const checks=['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus'].map(name=>
 `[[ $(docker exec "$API" sha256sum /app/src/${name}.mjs | cut -d' ' -f1) == ${sha(readFileSync(`.local/hg-realtime-release-85/api-overlay/src/${name}.mjs`))} ]] || die 'API85 module changed: ${name}'`).join('\n');
replace("ready || die 'API not ready'",checks+"\nready || die 'API not ready'");
script=script.replaceAll('REALTIME85','CATALOG86').replaceAll('.realtime85','.catalog86');
write('release-catalog-86.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`CATALOG86_RELEASE_PACKAGED index=${sha(index)} manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
