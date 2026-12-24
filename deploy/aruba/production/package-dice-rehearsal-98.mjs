import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-dice-rehearsal-98');
if(existsSync(out))throw Error('Immutable QA package exists');
cpSync('.local/hg-chat-rehearsal-91-v3',out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const write=(path,data)=>{
 mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);
 if(!paths.includes(path))paths.push(path);
};
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('062_vtt_dice_start_events.sql',readFileSync('deploy/aruba/sql/062_vtt_dice_start_events.sql'));
write('dice-http.mjs',readFileSync('deploy/aruba/qa/dice98-clone-http.mjs'));
let script=readFileSync(resolve(out,'rehearse-chat-91.sh'),'utf8');
const replace=(before,after)=>{
 if(!script.includes(before))throw Error('Rehearsal contract changed: '+before);
 script=script.replace(before,()=>after);
};
replace('== hollowgate-api:claimed-87','== hollowgate-api:chat-realtime-91');
replace('-chat91-$$','-dice98-$$');
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus']){
 const old=sha(readFileSync(`.local/hg-claimed-release-87/api-overlay/src/${name}.mjs`));
 const live=sha(readFileSync(`.local/hg-chat-release-91/api-overlay/src/${name}.mjs`));
 replace(`== ${old}`,`== ${live}`);
}
replace('for migration in 061_vtt_chat_change_events.sql;do','for migration in 062_vtt_dice_start_events.sql;do');
replace('docker logs "$QA" > "$EVIDENCE/api.log" 2>&1',
 `docker exec -i "$QA" node --input-type=module < "$ROOT/dice-http.mjs" > "$EVIDENCE/dice-http.log" 2>&1
cat "$EVIDENCE/dice-http.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1`);
write('rehearse-dice-98.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('DICE98_REHEARSAL_READY '+sha(readFileSync(resolve(out,'SHA256SUMS'))));
