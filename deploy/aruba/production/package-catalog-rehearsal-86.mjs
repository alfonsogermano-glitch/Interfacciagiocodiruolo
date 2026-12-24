import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-catalog-rehearsal-86');
if(existsSync(out))throw Error('Immutable QA package exists');
cpSync('.local/hg-realtime-auth-rehearsal-85',out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const write=(path,data)=>{
 mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);
 if(!paths.includes(path))paths.push(path);
};
for(const name of ['index','campaign-change-bus','catalog-event-stream','catalog-event-http'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('058_vtt_catalog_change_events.sql',readFileSync('deploy/aruba/sql/058_vtt_catalog_change_events.sql'));
write('catalog-http.mjs',readFileSync('deploy/aruba/qa/catalog86-clone-http.mjs'));
let script=readFileSync(resolve(out,'rehearse-realtime-auth-85.sh'),'utf8');
const replace=(old,value)=>{
 if(!script.includes(old))throw Error('Rehearsal contract changed: '+old);
 script=script.replace(old,()=>value);
};
replace('EXPECTED=sha256:93e85d590837ea6381ca9be577e81cc0b60df35dc20ff792de404e66bedec69c',
 '[[ $(docker inspect -f \'{{.Config.Image}}\' "$API") == hollowgate-api:realtime-85 ]] || { echo \'API baseline changed\';exit 1; }\nEXPECTED=$(docker inspect -f \'{{.Image}}\' "$API")');
replace('ID="$(date -u +%Y%m%dT%H%M%SZ)-realtime85-$$"','ID="$(date -u +%Y%m%dT%H%M%SZ)-catalog86-$$"');
replace('for module in index auth-http campaign-chat-service chat-presence campaign-change-bus;do',
 'for module in index auth-http campaign-chat-service chat-presence campaign-change-bus catalog-event-stream catalog-event-http;do');
replace('< "$ROOT/057_vtt_campaign_change_events.sql"','< "$ROOT/058_vtt_catalog_change_events.sql"');
const marker='docker logs "$QA" > "$EVIDENCE/api.log" 2>&1';
replace(marker,`docker exec -i "$QA" node --input-type=module < "$ROOT/catalog-http.mjs" \\
 > "$EVIDENCE/catalog-events.log" 2>&1
cat "$EVIDENCE/catalog-events.log"
${marker}`);
// Ensure API 85 source identity, not merely its mutable Docker tag.
const checks=['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus'].map(name=>{
 const hash=sha(readFileSync(`.local/hg-realtime-release-85/api-overlay/src/${name}.mjs`));
 return `[[ $(docker exec "$API" sha256sum /app/src/${name}.mjs | cut -d' ' -f1) == ${hash} ]] || { echo 'Baseline module changed: ${name}';exit 1; }`;
}).join('\n');
replace('clone_created=0',checks+'\nclone_created=0');
write('rehearse-catalog-86.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('CATALOG86_REHEARSAL_READY '+sha(readFileSync(resolve(out,'SHA256SUMS'))));
