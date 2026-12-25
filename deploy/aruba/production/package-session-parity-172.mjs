// Immutable production release bundle for Session parity (API + additive SQL + VTT).
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-session-parity-172');
if(existsSync(out))throw Error('Immutable release directory already exists');
mkdirSync(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const files=[];
function write(name,bytes){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);
 files.push(name);
}

const srcDir=resolve('apps/aruba-api/src');
const apiNames=readdirSync(srcDir).filter(name=>name.endsWith('.mjs')).sort();
if(apiNames.length!==80)throw Error('Unexpected API source count '+apiNames.length);
const manifest=[];
for(const name of apiNames){
 const bytes=readFileSync(resolve(srcDir,name));
 write('api-overlay/src/'+name,bytes);
 manifest.push(`${sha(bytes)}  ${name}`);
}
write('SRCSHA256',Buffer.from(manifest.join('\n')+'\n'));

const tests=[
 'chapter-map-service.test.mjs','chapter-http.test.mjs',
 'campaign-notes-service.test.mjs','campaign-notes-http.test.mjs',
 'signaling-identity-service.test.mjs','signaling-session-coordinator.test.mjs',
 'signaling-websocket-gateway.test.mjs','turn-credential-service.test.mjs',
 'turn-credential-http.test.mjs','game-session-bootstrap.test.mjs','auth-http.test.mjs',
];
for(const name of tests)
 write('api-overlay/test/'+name,readFileSync(resolve('apps/aruba-api/test/'+name)));
write('api-overlay/package.json',readFileSync(resolve('apps/aruba-api/package.json')));
write('api-overlay/Dockerfile',`ARG HG_BASE_IMAGE
FROM \${HG_BASE_IMAGE}
COPY --chmod=0644 package.json /app/package.json
COPY --chmod=0644 src/ /app/src/
COPY --chmod=0644 test/ /app/test/
`);

write('082_vtt_campaign_note_change_events.sql',
 readFileSync('deploy/aruba/sql/082_vtt_campaign_note_change_events.sql'));
write('083_vtt_campaign_note_revisions.sql',
 readFileSync('deploy/aruba/sql/083_vtt_campaign_note_revisions.sql'));
write('002_chapter_map_images.sql',
 readFileSync('deploy/aruba/sql/chapters/002_chapter_map_images.sql'));

const build=resolve('deploy/aruba/dist/vtt-pilot');
const index=readFileSync(resolve(build,'index.html'));
if(sha(index)!=='f8eadf0925bee8c7767171d153a136a5ab37ea79ff399794efa701ea34850895')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BBqvZ-HE.js')||
   !index.toString().includes('/vtt/assets/index-BN7BN5OV.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets=[
 'condition-incapacitated-v2.svg','condition-incapacitated.svg',
 'condition-paralyzed-v3.png','condition-prone-v2.svg','condition-prone.svg',
 'condition-restrained-original.png','condition-restrained-v2.png',
 'condition-restrained.png','condition-stunned-v2.png','condition-stunned.png',
 'condition-unconscious.png','death-skull.svg','dice3dRenderer-BeTLr9o2.js',
 'hollowgate-logo.png','icon-source-1024.png','index-BBqvZ-HE.js','index-BN7BN5OV.css',
];
const assetDir=resolve(build,'assets');
for(const name of assets){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 write('vtt/assets/'+name,readFileSync(path));
}
if(sha(readFileSync(resolve(assetDir,'index-BBqvZ-HE.js')))!=='d1537df81c87b4247e66f5f973c91271ab4057947327764dcb2da24815606b48')
 throw Error('Unexpected VTT JS hash');
if(sha(readFileSync(resolve(assetDir,'index-BN7BN5OV.css')))!=='f0798173cc318a50973963c86bc7b90037fe540e6e1cb3b1f867e1be7b4d5332')
 throw Error('Unexpected VTT CSS hash');

write('release.sh',readFileSync('deploy/aruba/production/release-session-parity-172.sh'));

writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`SESSION_PARITY_172_READY files=${files.length} index=${sha(index)}`);
