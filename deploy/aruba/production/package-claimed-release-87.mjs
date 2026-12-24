import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-claimed-release-87');
if(existsSync(out))throw Error('Immutable release exists');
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
const migrations=['059_vtt_claimed_character_personal_copy.sql','060_vtt_gm_claim_custody.sql'];
write('claimed-87-atomic.sql','BEGIN;\n'+migrations.map(name=>{
 const sql=readFileSync('deploy/aruba/sql/'+name,'utf8');
 if((sql.match(/^BEGIN;$/gm)??[]).length!==1||(sql.match(/^COMMIT;$/gm)??[]).length!==1)
  throw Error('Migration transaction contract changed: '+name);
 return sql.replace(/^BEGIN;$/m,'').replace(/^COMMIT;$/m,'');
}).join('\n')+'\nCOMMIT;\n');
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
write('vtt/index.html',index);
for(const name of readdirSync('deploy/aruba/dist/vtt-pilot/assets'))
 write(`vtt/assets/${name}`,readFileSync(`deploy/aruba/dist/vtt-pilot/assets/${name}`));
let script=readFileSync('.local/hg-catalog-release-86/release-catalog-86.sh','utf8');
const replace=(before,after)=>{
 if(!script.includes(before))throw Error('Release contract changed: '+before);
 script=script.replace(before,()=>after);
};
const baselineIndex=sha(readFileSync('.local/hg-catalog-release-86/vtt/index.html'));
replace('OLD=437be8cd578ce10261032c70f9209b17ddd0583d4152417d0acc9d6206fb5136',`OLD=${baselineIndex}`);
replace(`NEW=${baselineIndex}`,`NEW=${sha(index)}`);
replace('== hollowgate-api:realtime-85','== hollowgate-api:catalog-realtime-86');
replace('IMAGE=hollowgate-api:catalog-realtime-86','IMAGE=hollowgate-api:claimed-87');
replace('BASELINE=hollowgate-api:catalog-realtime-86-baseline','BASELINE=hollowgate-api:claimed-87-baseline');
replace('BACKUP=/opt/hollowgate/backups/20261206-catalog-realtime-86','BACKUP=/opt/hollowgate/backups/20261206-claimed-87');
replace("notify_catalog_change()","reclaim_owned_catalog_character(uuid,uuid,integer)");
replace('bash "$ROOT/rehearse-catalog-86.sh" --rehearse','bash "$ROOT/rehearse-claimed-87.sh" --rehearse');
replace('for module in index auth-http campaign-chat-service chat-presence campaign-change-bus catalog-event-stream catalog-event-http;do',
 `for module in ${modules.join(' ')};do`);
replace('"$ROOT/058_vtt_catalog_change_events.sql"','"$ROOT/claimed-87-atomic.sql"');
replace('SQL 058','SQL 059/060');
replace('Live two-session catalog acceptance remains required; editors defer list updates until closed.',
 'Live two-session acceptance required: claimant personal copy, retained GM original, reclaim; copies are never rolled back.');
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus']){
 const old=sha(readFileSync(`.local/hg-realtime-release-85/api-overlay/src/${name}.mjs`));
 const fresh=sha(readFileSync(`.local/hg-catalog-release-86/api-overlay/src/${name}.mjs`));
 replace(`== ${old}`,`== ${fresh}`);
}
const baselineService=sha(execFileSync('git',['show','HEAD:apps/aruba-api/src/logical-character-catalog-service.mjs']));
replace("ready || die 'API not ready'",
 `[[ $(docker exec "$API" sha256sum /app/src/logical-character-catalog-service.mjs | cut -d' ' -f1) == ${baselineService} ]] || die 'Logical catalog service baseline changed'
ready || die 'API not ready'`);
// New GET route is always authenticated; never expose physical-owner listing.
replace('[[ $code == 401 ]] || die "Public catalog boundary differs: $code"',
 `[[ $code == 401 ]] || die "Public catalog boundary differs: $code"
code=$(curl -sS -o "$BACKUP/unauthenticated-custody.json" -w '%{http_code}' --max-time 15 "$BASE/vtt/catalog/claimed-custody")
[[ $code == 401 ]] || die "Public custody boundary differs: $code"`);
script=script.replaceAll('CATALOG86','CLAIMED87').replaceAll('.catalog86','.claimed87');
write('release-claimed-87.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`CLAIMED87_RELEASE_PACKAGED index=${sha(index)} manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
