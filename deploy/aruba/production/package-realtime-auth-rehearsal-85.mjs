import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-realtime-auth-rehearsal-85');
if(existsSync(out))throw Error('Immutable QA package exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=[];
const write=(path,data)=>{mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);paths.push(path);};
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('api-overlay/Dockerfile','ARG HG_BASE_IMAGE\nFROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\n');
write('057_vtt_campaign_change_events.sql',readFileSync('deploy/aruba/sql/057_vtt_campaign_change_events.sql'));
let fixture=readFileSync('deploy/aruba/qa/realtime85-clone-fixture.sql','utf8');
for(const [index,letter] of ['A','B'].entries()){
 fixture+=`\nINSERT INTO hollowgate_auth.sessions(user_id,token_hash,expires_at) VALUES(
 'a8500000-0000-4000-8000-00000000000${index+1}',decode('${sha(letter.repeat(43))}','hex'),now()+interval '10 minutes');\n`;
}
write('clone-fixture.sql',fixture);
write('clone-http.mjs',readFileSync('deploy/aruba/qa/realtime85-clone-http.mjs'));
let script=readFileSync('deploy/aruba/production/rehearse-realtime-85.sh','utf8');
const marker='docker logs "$QA" > "$EVIDENCE/api.log" 2>&1';
if(!script.includes(marker))throw Error('Rehearsal contract changed');
script=script.replace(marker,`docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \\
 < "$ROOT/clone-fixture.sql" > "$EVIDENCE/fixture.log" 2>&1
docker exec -i "$QA" node --input-type=module < "$ROOT/clone-http.mjs" \\
 > "$EVIDENCE/authenticated-streams.log" 2>&1
cat "$EVIDENCE/authenticated-streams.log"
${marker}`);
write('rehearse-realtime-auth-85.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('REALTIME85_AUTH_REHEARSAL_READY '+sha(readFileSync(resolve(out,'SHA256SUMS'))));
