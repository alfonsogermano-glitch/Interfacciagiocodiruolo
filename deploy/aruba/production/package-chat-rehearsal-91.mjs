import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-chat-rehearsal-91-v3');
if(existsSync(out))throw Error('Immutable QA package exists');
cpSync('.local/hg-claimed-rehearsal-87',out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const write=(path,data)=>{
 mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);
 if(!paths.includes(path))paths.push(path);
};
const modules=['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus',
 'catalog-event-http','catalog-event-stream','logical-character-catalog-service'];
for(const name of modules)write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('061_vtt_chat_change_events.sql',readFileSync('deploy/aruba/sql/061_vtt_chat_change_events.sql'));
write('chat-http.mjs',readFileSync('deploy/aruba/qa/chat91-clone-http.mjs'));
let script=readFileSync(resolve(out,'rehearse-claimed-87.sh'),'utf8');
const replace=(before,after)=>{
 if(!script.includes(before))throw Error('Rehearsal contract changed: '+before);
 script=script.replace(before,()=>after);
};
replace('== hollowgate-api:catalog-realtime-86','== hollowgate-api:claimed-87');
replace('-claimed87-$$','-chat91-$$');
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus']){
 const old=sha(readFileSync(`.local/hg-catalog-release-86/api-overlay/src/${name}.mjs`));
 const fresh=sha(readFileSync(`.local/hg-claimed-release-87/api-overlay/src/${name}.mjs`));
 replace(`== ${old}`,`== ${fresh}`);
}
// Replace the inherited logical-catalog HEAD guard with the actual release87 hash.
script=script.replace(/^.*docker exec "\$API" sha256sum \/app\/src\/logical-character-catalog-service\.mjs.*$/m,
 ()=>`[[ $(docker exec "$API" sha256sum /app/src/logical-character-catalog-service.mjs | cut -d' ' -f1) == ${sha(readFileSync('.local/hg-claimed-release-87/api-overlay/src/logical-character-catalog-service.mjs'))} ]] || { echo 'Logical service baseline changed';exit 1; }`);
replace('for migration in 059_vtt_claimed_character_personal_copy.sql 060_vtt_gm_claim_custody.sql;do',
 'for migration in 061_vtt_chat_change_events.sql;do');
replace('docker logs "$QA" > "$EVIDENCE/api.log" 2>&1',
 `docker exec -i "$QA" node --input-type=module < "$ROOT/chat-http.mjs" > "$EVIDENCE/chat-http.log" 2>&1
cat "$EVIDENCE/chat-http.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1`);
write('rehearse-chat-91.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('CHAT91_REHEARSAL_READY '+sha(readFileSync(resolve(out,'SHA256SUMS'))));
