import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-chat-avatar-121');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-avatar-surfaces-119',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync(dirname(resolve(out,name)),{recursive:true});
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
write('api-overlay/src/campaign-chat-service.mjs',readFileSync('apps/aruba-api/src/campaign-chat-service.mjs'));
write('069_vtt_chat_participant_avatar.sql',readFileSync('deploy/aruba/sql/069_vtt_chat_participant_avatar.sql'));
// Extend the authenticated clone check to the chat participant directory.
let http=readFileSync(resolve(out,'avatar118-http.mjs'),'utf8');
http=replace(http,"assert.equal((await fetch(root+'/auth/me')).status,401);",
`const chat=await fetch(root+'/vtt/campaigns/a8500000-0000-4000-8000-000000000003/chat/participants',{headers:{cookie:gm}});
assert.equal(chat.status,200);
assert.equal((await chat.json()).participants.find(p=>p.id==='a8500000-0000-4000-8000-000000000002').avatarUrl,expected);
assert.equal((await fetch(root+'/auth/me')).status,401);`);
write('avatar118-http.mjs',http);
// Rehearsal: 069 on top of the live schema.
let rehearsal=readFileSync(resolve(out,'rehearse-avatar-surfaces-119.sh'),'utf8');
rehearsal=replace(rehearsal,'hollowgate-api:avatar-recovery-118','hollowgate-api:avatar-surfaces-119');
rehearsal=replace(rehearsal,'068_vtt_roster_avatar.sql','069_vtt_chat_participant_avatar.sql');
rehearsal=rehearsal.replaceAll('-roster119-$$','-chatavatar121-$$');
write('rehearse-chat-avatar-121.sh',rehearsal);
// Release: API+SQL, UI bytes unchanged (same public index before and after).
let release=readFileSync(resolve(out,'release-avatar-surfaces-119.sh'),'utf8');
release=replace(release,'IMAGE=hollowgate-api:avatar-surfaces-119','IMAGE=hollowgate-api:chat-avatar-121');
release=replace(release,'BASELINE=hollowgate-api:avatar-surfaces-119-baseline','BASELINE=hollowgate-api:chat-avatar-121-baseline');
release=replace(release,"p.proname='list_owned_campaign_roster' AND pg_get_function_result(p.oid) LIKE '%avatar_url%'",
 "p.proname='list_campaign_chat_participants' AND pg_get_function_result(p.oid) LIKE '%avatar_url%'");
release=replace(release,'roster avatar already installed','chat avatar already installed');
release=replace(release,'068_vtt_roster_avatar.sql','069_vtt_chat_participant_avatar.sql');
release=replace(release,'migration068.log','migration069.log');
release=release.replaceAll('20261208-avatar-surfaces-119','20261208-chat-avatar-121')
 .replaceAll('hg-avatar-surfaces-119','hg-chat-avatar-121')
 .replaceAll('/releases/.avatar-surfaces-119.','/releases/.chat-avatar-121.')
 .replaceAll('release-avatar-surfaces-119.sh','release-chat-avatar-121.sh')
 .replaceAll('rehearse-avatar-surfaces-119.sh','rehearse-chat-avatar-121.sh')
 .replaceAll('AVATAR_SURFACES_119','CHAT_AVATAR_121');
const current='32ac8cf5b331f50f67ed8a7e7bed312ca2bcf0475ff9408a19bf1600afb15a00';
write('vtt/index.html',readFileSync('.local/hg-member-avatar-120/vtt/index.html'));
release=release.replace(/^OLD=.*$/m,`OLD=${current}`).replace(/^NEW=.*$/m,`NEW=${current}`);
write('release-chat-avatar-121.sh',release);
for(const name of ['release-avatar-surfaces-119.sh','rehearse-avatar-surfaces-119.sh']){
 const i=paths.indexOf(name);
 if(i>=0){paths.splice(i,1);unlinkSync(resolve(out,name));}
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('CHAT_AVATAR_121_READY');
