import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-invite-status-161');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=[];
function write(name,bytes){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);paths.push(name);
}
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
write('082_vtt_invite_status_priority.sql',
 readFileSync('deploy/aruba/sql/082_vtt_invite_status_priority.sql'));
const previous=readFileSync('deploy/aruba/sql/081_vtt_targeted_invite_eligibility.sql','utf8');
const start=previous.indexOf('CREATE FUNCTION hollowgate_vtt.list_campaign_invitees_for_campaign(');
const end=previous.indexOf('\n$$;',start);
if(start<0||end<0)throw Error('Previous search function missing');
write('restore-invite-search.sql','BEGIN;\n'+previous.slice(start,end+4)
 .replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION')+'\nCOMMIT;\n');
for(const name of ['fixture.sql','rehearse.sh'])
 write(name,readFileSync('deploy/aruba/production/invite-status-161/'+name));
let release=readFileSync('deploy/aruba/production/invite-status-161/release.sh','utf8');
if(!release.includes('@NEW@')||!release.includes('INVITE_STATUS_161'))
 throw Error('Unexpected release script');
release=release.replaceAll('@NEW@',sha(index));
write('release.sh',release);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`INVITE_STATUS_161_READY index=${sha(index)} assets=${seen.size}`);
