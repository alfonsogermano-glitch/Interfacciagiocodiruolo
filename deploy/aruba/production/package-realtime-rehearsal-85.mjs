import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
const out=resolve('.local/hg-realtime-rehearsal-85');
if(existsSync(out))throw Error('Immutable rehearsal package exists');
const paths=[];
function copy(from,to){
 mkdirSync(dirname(resolve(out,to)),{recursive:true});copyFileSync(from,resolve(out,to));paths.push(to);
}
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus'])
 copy(`apps/aruba-api/src/${name}.mjs`,`api-overlay/src/${name}.mjs`);
copy('deploy/aruba/sql/057_vtt_campaign_change_events.sql','057_vtt_campaign_change_events.sql');
copy('deploy/aruba/production/rehearse-realtime-85.sh','rehearse-realtime-85.sh');
writeFileSync(resolve(out,'api-overlay/Dockerfile'),
 'ARG HG_BASE_IMAGE\nFROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\n');
paths.push('api-overlay/Dockerfile');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('REALTIME85_REHEARSAL_PACKAGE_READY '+sha(readFileSync(resolve(out,'SHA256SUMS'))));
