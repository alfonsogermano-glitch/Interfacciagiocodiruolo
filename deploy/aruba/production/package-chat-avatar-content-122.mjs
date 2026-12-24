import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-chat-avatar-content-122');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-chat-avatar-121-v2',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync2(name);
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
import {mkdirSync} from 'node:fs';
function mkdirSync2(name){mkdirSync(dirname(resolve(out,name)),{recursive:true});}
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
for(const name of ['index','auth-http','campaign-chat-service','campaign-roster-service','user-avatar-service'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('070_vtt_user_avatar_content.sql',readFileSync('deploy/aruba/sql/070_vtt_user_avatar_content.sql'));
// Authenticated clone check: short stable URLs, binary endpoint, authorization.
let http=readFileSync(resolve(out,'avatar118-http.mjs'),'utf8');
http=http.replaceAll("assert.equal(member.avatarUrl,expected);",
 `assert.equal(member.avatarUrl,\`/vtt/user-avatar/\${'a8500000-0000-4000-8000-000000000002'}/content\`);
const memberImage=await fetch(root+member.avatarUrl,{headers:{cookie:gm}});
assert.equal(memberImage.status,200);
assert.equal(memberImage.headers.get('content-type'),'image/jpeg');
assert.ok((await memberImage.arrayBuffer()).byteLength>0);`);
http=http.replace("assert.equal((await chat.json()).participants.find(p=>p.id==='a8500000-0000-4000-8000-000000000002').avatarUrl,expected);",
 `const chatPerson=(await chat.json()).participants.find(p=>p.id==='a8500000-0000-4000-8000-000000000002');
assert.equal(chatPerson.avatarUrl,'/vtt/user-avatar/a8500000-0000-4000-8000-000000000002/content');
const outsiderAvatar=await fetch(root+chatPerson.avatarUrl);
assert.equal(outsiderAvatar.status,401);
const messages=await fetch(root+'/vtt/campaigns/a8500000-0000-4000-8000-000000000003/chat',{headers:{cookie:gm}});
assert.equal(messages.status,200);
const withSender=(await messages.json()).messages.find(m=>m.senderId==='a8500000-0000-4000-8000-000000000002');
if(withSender)assert.equal(withSender.senderAvatarUrl,'/vtt/user-avatar/a8500000-0000-4000-8000-000000000002/content');`);
http=http.replace('AVATAR119_CLONE_OK: recovered avatar in /auth/me, bootstrap and owner roster, unauthenticated boundary',
 'AVATAR122_CLONE_OK: short avatar URLs in roster, chat directory and messages; binary endpoint authorized; unauthenticated boundary');
write('avatar118-http.mjs',http);
// Rehearsal.
let rehearsal=readFileSync(resolve(out,'rehearse-chat-avatar-121-v2.sh'),'utf8');
rehearsal=replace(rehearsal,'hollowgate-api:avatar-surfaces-119','hollowgate-api:chat-avatar-121');
rehearsal=replace(rehearsal,'069_vtt_chat_participant_avatar.sql','070_vtt_user_avatar_content.sql');
rehearsal=replace(rehearsal,'campaign-roster-service;do','campaign-roster-service user-avatar-service;do');
write('rehearse-chat-avatar-content-122.sh',rehearsal);
// Release.
let release=readFileSync(resolve(out,'release-chat-avatar-121-v2.sh'),'utf8');
release=replace(release,'hollowgate-api:avatar-surfaces-119','hollowgate-api:chat-avatar-121');
release=replace(release,'IMAGE=hollowgate-api:chat-avatar-121','IMAGE=hollowgate-api:chat-avatar-content-122');
release=replace(release,'BASELINE=hollowgate-api:chat-avatar-121-baseline','BASELINE=hollowgate-api:chat-avatar-content-122-baseline');
release=replace(release,"p.proname='list_campaign_chat_participants' AND pg_get_function_result(p.oid) LIKE '%avatar_url%'",
 "to_regprocedure('hollowgate_vtt.read_authorized_user_avatar(uuid,uuid)') IS NOT NULL");
release=replace(release,'069_vtt_chat_participant_avatar.sql','070_vtt_user_avatar_content.sql');
release=replace(release,'migration069.log','migration070.log');
release=release.split('campaign-roster-service;do').join('campaign-roster-service user-avatar-service;do');
release=release.replaceAll('20261208-chat-avatar-121-v2','20261208-chat-avatar-content-122')
 .replaceAll('hg-chat-avatar-121-v2','hg-chat-avatar-content-122')
 .replaceAll('/releases/.chat-avatar-121-v2.','/releases/.chat-avatar-content-122.')
 .replaceAll('release-chat-avatar-121-v2.sh','release-chat-avatar-content-122.sh')
 .replaceAll('rehearse-chat-avatar-121-v2.sh','rehearse-chat-avatar-content-122.sh')
 .replaceAll('CHAT_AVATAR_121_V2','CHAT_AVATAR_CONTENT_122');
write('release-chat-avatar-content-122.sh',release);
for(const name of ['release-chat-avatar-121-v2.sh','rehearse-chat-avatar-121-v2.sh']){
 const i=paths.indexOf(name);
 if(i>=0){paths.splice(i,1);unlinkSync(resolve(out,name));}
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('CHAT_AVATAR_CONTENT_122_READY');
