// Immutable release bundle for real-time notifications and palette fixes.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-notification-live-158');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=[];
function write(name,bytes){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);paths.push(name);
}
for(const name of readdirSync('apps/aruba-api/src').filter(name=>name.endsWith('.mjs')))
 write('api-overlay/src/'+name,readFileSync('apps/aruba-api/src/'+name));
for(const name of [
 'campaign-invite-notification-service.test.mjs','campaign-targeted-invite-http.test.mjs',
  'campaign-invite-http.test.mjs','auth-http.test.mjs',
  'catalog-event-http.test.mjs','catalog-event-stream.test.mjs',
])write('api-overlay/test/'+name,readFileSync('apps/aruba-api/test/'+name));
write('api-overlay/Dockerfile',`ARG HG_BASE_IMAGE
FROM \${HG_BASE_IMAGE}
COPY --chmod=0644 src/ /app/src/
COPY --chmod=0755 test/ /app/test/
`);
write('080_vtt_targeted_invite_notification_events.sql',
 readFileSync('deploy/aruba/sql/080_vtt_targeted_invite_notification_events.sql'));
const previous=readFileSync('deploy/aruba/sql/078_vtt_campaign_targeted_invites.sql','utf8');
const start=previous.indexOf('CREATE FUNCTION hollowgate_vtt.invite_campaign_account(');
const end=previous.indexOf('\nEND $$;',start);
if(start<0||end<0)throw Error('Missing previous invite function');
write('restore-invite-function.sql','BEGIN;\n'+previous.slice(start,end+8)
 .replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION')+'\nCOMMIT;\n');
for(const name of ['fixture.sql','clone-http.mjs','rehearse.sh'])
 write(name,readFileSync('deploy/aruba/production/notification-live-158/'+name));
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html');
write('vtt/index.html',index);
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const seen=new Set();
while(pending.length){
 const name=pending.pop();
 if(seen.has(name)||!available.has(name))continue;
 seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 write('vtt/assets/'+name,bytes);
 for(const match of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(match[1]))pending.push(match[1]);
}
let release=readFileSync('deploy/aruba/production/notification-live-158/release.sh','utf8');
if(!release.includes('@NEW@'))throw Error('Missing hash placeholder');
release=release.replaceAll('@NEW@',sha(index));
write('release.sh',release);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`NOTIFICATION_LIVE_158_READY index=${sha(index)} assets=${seen.size}`);
