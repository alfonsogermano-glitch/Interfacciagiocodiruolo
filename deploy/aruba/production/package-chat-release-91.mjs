import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-chat-release-91');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-chat-rehearsal-91-v3',out,{recursive:true});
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
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
write('vtt/index.html',index);
for(const name of readdirSync('deploy/aruba/dist/vtt-pilot/assets'))
 write(`vtt/assets/${name}`,readFileSync(`deploy/aruba/dist/vtt-pilot/assets/${name}`));
let script=readFileSync('.local/hg-claimed-release-87/release-claimed-87.sh','utf8');
const replace=(before,after)=>{
 if(!script.includes(before))throw Error('Release contract changed: '+before);
 script=script.replace(before,()=>after);
};
replace('OLD=58ad2a9400e352c949523280f6a2166118af7aa21772300cef0d8e192171edf1',
 'OLD=3e2abd987990be95c7335b522b3203c3d09542457f9153b1546ff57fbb926136');
replace('NEW=06dc6a4de0a90737e8ae9c68a5a5d87a3dd7de88423830e3704c12492ce2e895',`NEW=${sha(index)}`);
replace('== hollowgate-api:catalog-realtime-86','== hollowgate-api:claimed-87');
replace('IMAGE=hollowgate-api:claimed-87','IMAGE=hollowgate-api:chat-realtime-91');
replace('BASELINE=hollowgate-api:claimed-87-baseline','BASELINE=hollowgate-api:chat-realtime-91-baseline');
replace('BACKUP=/opt/hollowgate/backups/20261206-claimed-87','BACKUP=/opt/hollowgate/backups/20261207-chat-realtime-91');
replace('reclaim_owned_catalog_character(uuid,uuid,integer)','notify_chat_change()');
replace('bash "$ROOT/rehearse-claimed-87.sh" --rehearse','bash "$ROOT/rehearse-chat-91.sh" --rehearse');
replace('"$ROOT/claimed-87-atomic.sql"','"$ROOT/061_vtt_chat_change_events.sql"');
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus']){
 const old=sha(readFileSync(`.local/hg-catalog-release-86/api-overlay/src/${name}.mjs`));
 const fresh=sha(readFileSync(`.local/hg-claimed-release-87/api-overlay/src/${name}.mjs`));
 replace(`== ${old}`,`== ${fresh}`);
}
script=script.replace(/^.*docker exec "\$API" sha256sum \/app\/src\/logical-character-catalog-service\.mjs.*$/m,
 ()=>`[[ $(docker exec "$API" sha256sum /app/src/logical-character-catalog-service.mjs | cut -d' ' -f1) == ${sha(readFileSync('.local/hg-claimed-release-87/api-overlay/src/logical-character-catalog-service.mjs'))} ]] || die 'Logical service baseline changed'`);
script=script.replaceAll('CLAIMED87','CHAT91').replaceAll('.claimed87','.chat91')
 .replaceAll('SQL 059/060','SQL 061')
 .replaceAll('Live two-session acceptance required: claimant personal copy, retained GM original, reclaim; copies are never rolled back.',
  'Live two-session acceptance required: public/private chat, reactions, deletes, roll history and reconnect.');
write('release-chat-91.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`CHAT91_RELEASE_PACKAGED index=${sha(index)} manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
