import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';

// Candidate payload only, deliberately no production apply launcher.
// Clone rehearsal must approve this exact manifest before release packaging.
const out=resolve('.local/hg-realtime-candidate-85');
if(existsSync(out))throw Error('Candidate exists; do not overwrite reviewed evidence');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const baseline=[
 ['.local/hg-campaign-delete-64/api-overlay/src/index.mjs','0e009c9b44d9fa63b6ed97554004b4c4249b627b469a7d75a909402663bc7d06'],
 ['.local/hg-campaign-delete-64/api-overlay/src/auth-http.mjs','e1d4b9a44d017f59b046a38d1dfe0f8a24aeb425a1f6eb8753079712c03a24e1'],
 ['.local/hg-chat-corrections-30/api-overlay/src/campaign-chat-service.mjs','b32bb1f657f053921e631bbf2dad1c379e9a74a678fe499366cd017bd30abd1d'],
 ['.local/hg-chat-corrections-30/api-overlay/src/chat-presence.mjs','3b4099e1353c94b672d60e81b8b039714e0a702628c90c0fb57a938b41adb43e'],
];
for(const [path,hash] of baseline)if(sha(readFileSync(path))!==hash)throw Error('Live baseline mismatch: '+path);
const paths=[];
const copy=(from,to)=>{
 mkdirSync(dirname(resolve(out,to)),{recursive:true});
 copyFileSync(from,resolve(out,to));paths.push(to);
};
for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus'])
 copy(`apps/aruba-api/src/${name}.mjs`,`api-overlay/src/${name}.mjs`);
copy('deploy/aruba/sql/057_vtt_campaign_change_events.sql','sql/057_vtt_campaign_change_events.sql');
copy('deploy/aruba/dist/vtt-pilot/index.html','vtt/index.html');
// Include the complete generated asset set: don't infer transitive dependencies
// from just the entry chunk, and don't remove any existing live assets.
for(const name of readdirSync('deploy/aruba/dist/vtt-pilot/assets'))
 copy(`deploy/aruba/dist/vtt-pilot/assets/${name}`,`vtt/assets/${name}`);
writeFileSync(resolve(out,'BASELINE.json'),JSON.stringify({
 image:'sha256:93e85d590837ea6381ca9be577e81cc0b60df35dc20ff792de404e66bedec69c',
 index:'6239dddf0aadaaebf6d4ffe8357f3210436c610fc4cd57e490ce0f2990a93b36',
 modules:Object.fromEntries(baseline.map(([path,hash])=>[path.split('/').at(-1),hash])),
 status:'CANDIDATE_ONLY_NOT_APPROVED_FOR_PRODUCTION',
},null,2)+'\n');paths.push('BASELINE.json');
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`REALTIME_85_CANDIDATE_READY manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))} files=${paths.length}`);
