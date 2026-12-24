import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-realtime-release-85');
if(existsSync(out))throw Error('Immutable release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
cpSync('.local/hg-realtime-proxy-rehearsal-85-v2',out,{recursive:true});
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const write=(path,data)=>{
 mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);
 if(!paths.includes(path))paths.push(path);
};
// Refresh from reviewed working sources; never silently reuse stale candidates.
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('057_vtt_campaign_change_events.sql',readFileSync('deploy/aruba/sql/057_vtt_campaign_change_events.sql'));
write('clone-http.mjs',readFileSync('deploy/aruba/qa/realtime85-clone-http.mjs'));
const index=readFileSync('deploy/aruba/dist/vtt-pilot/index.html');
write('vtt/index.html',index);
for(const name of readdirSync('deploy/aruba/dist/vtt-pilot/assets'))
 write(`vtt/assets/${name}`,readFileSync(`deploy/aruba/dist/vtt-pilot/assets/${name}`));
const launcher=readFileSync('deploy/aruba/production/release-realtime-85.sh','utf8');
if(!launcher.includes('NEW=REPLACE_CANDIDATE_INDEX'))throw Error('Launcher contract changed');
write('release-realtime-85.sh',launcher.replace('NEW=REPLACE_CANDIDATE_INDEX',()=>`NEW=${sha(index)}`));
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`REALTIME85_RELEASE_PACKAGED index=${sha(index)} manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
