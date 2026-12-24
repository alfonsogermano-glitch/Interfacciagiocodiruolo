import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
const out=resolve('.local/hg-claimed-rehearsal-87');
if(existsSync(out))throw Error('Immutable QA package exists');
cpSync('.local/hg-catalog-rehearsal-86',out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const write=(path,data)=>{
 mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);
 if(!paths.includes(path))paths.push(path);
};
const modules=['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus',
 'catalog-event-http','catalog-event-stream','logical-character-catalog-service'];
for(const name of modules)write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
for(const name of ['059_vtt_claimed_character_personal_copy.sql','060_vtt_gm_claim_custody.sql'])
 write(name,readFileSync('deploy/aruba/sql/'+name));
write('claimed-http.mjs',readFileSync('deploy/aruba/qa/claimed87-clone-http.mjs'));
let fixture=readFileSync(resolve(out,'clone-fixture.sql'),'utf8');
fixture+=`
INSERT INTO hollowgate_vtt.character_drafts(id,owner_id,logical_owner_id,campaign_id,name,ruleset,
 sheet_data,status,available_for_players)
VALUES('a8500000-0000-4000-8000-000000000004','a8500000-0000-4000-8000-000000000001',
 'a8500000-0000-4000-8000-000000000001','a8500000-0000-4000-8000-000000000003','Claimed QA','hsc',
 '{"style":"Jock","viaggio":"Campione","ambiti":{},"abilita":{},"tratti":[],"equipment":[],"gmPrivateMarker":"do-not-copy"}',
 'active',true);
SELECT hollowgate_vtt.claim_available_character('a8500000-0000-4000-8000-000000000002','a8500000-0000-4000-8000-000000000004');
`;
write('clone-fixture.sql',fixture);
let script=readFileSync(resolve(out,'rehearse-catalog-86.sh'),'utf8');
const replace=(before,after)=>{
 if(!script.includes(before))throw Error('Rehearsal contract changed: '+before);
 script=script.replace(before,()=>after);
};
replace('== hollowgate-api:realtime-85','== hollowgate-api:catalog-realtime-86');
replace('-catalog86-$$','-claimed87-$$');
const serviceBaseline=sha(execFileSync('git',['show','HEAD:apps/aruba-api/src/logical-character-catalog-service.mjs']));
replace('clone_created=0',`[[ $(docker exec "$API" sha256sum /app/src/logical-character-catalog-service.mjs | cut -d' ' -f1) == ${serviceBaseline} ]] || { echo 'Logical catalog service baseline changed';exit 1; }
clone_created=0`);
// Replace the inherited API85 hash guards with API86 guards.
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus']){
 const old=sha(readFileSync(`.local/hg-realtime-release-85/api-overlay/src/${name}.mjs`));
 const fresh=sha(readFileSync(`.local/hg-catalog-release-86/api-overlay/src/${name}.mjs`));
 replace(`== ${old}`,`== ${fresh}`);
}
replace('for module in index auth-http campaign-chat-service chat-presence campaign-change-bus catalog-event-stream catalog-event-http;do',
 `for module in ${modules.join(' ')};do`);
replace('docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \\\n+ < "$ROOT/058_vtt_catalog_change_events.sql" > "$EVIDENCE/migration.log" 2>&1'.replace('\n+','\n'),
 `for migration in 059_vtt_claimed_character_personal_copy.sql 060_vtt_gm_claim_custody.sql;do
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" < "$ROOT/$migration" > "$EVIDENCE/$migration.log" 2>&1
done`);
const marker='docker logs "$QA" > "$EVIDENCE/api.log" 2>&1';
replace(marker,`docker exec -i "$QA" node --input-type=module < "$ROOT/claimed-http.mjs" > "$EVIDENCE/claimed-http.log" 2>&1
cat "$EVIDENCE/claimed-http.log"
${marker}`);
write('rehearse-claimed-87.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('CLAIMED87_REHEARSAL_READY '+sha(readFileSync(resolve(out,'SHA256SUMS'))));
