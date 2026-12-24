import {readFileSync,writeFileSync,cpSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-chat-avatar-content-122-v3');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-chat-avatar-content-122-v2',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
// Diagnostic clone only: both principal and member have an avatar, and a
// failure prints the API log instead of discarding the container silently.
let http=readFileSync(resolve(out,'avatar118-http.mjs'),'utf8');
http=replace(http,"const memberImage=await fetch(root+member.avatarUrl,{headers:{cookie:gm}});\nassert.equal(memberImage.status,200);",
`const selfImage=await fetch(root+'/vtt/user-avatar/a8500000-0000-4000-8000-000000000001/content',{headers:{cookie:gm}});
assert.equal(selfImage.status,200,'self avatar: '+selfImage.status+' '+await selfImage.clone().text());
const memberImage=await fetch(root+member.avatarUrl,{headers:{cookie:gm}});
assert.equal(memberImage.status,200,'member avatar: '+memberImage.status+' '+await memberImage.clone().text());`);
writeFileSync(resolve(out,'avatar118-http.mjs'),http);
let rehearsal=readFileSync(resolve(out,'rehearse-chat-avatar-content-122-v2.sh'),'utf8');
rehearsal=replace(rehearsal,`UPDATE hollowgate_auth.users SET avatar_url='data:image/jpeg;base64,AAAA' WHERE id='a8500000-0000-4000-8000-000000000002'`,
 `UPDATE hollowgate_auth.users SET avatar_url='data:image/jpeg;base64,AAAA' WHERE id IN ('a8500000-0000-4000-8000-000000000001','a8500000-0000-4000-8000-000000000002')`);
rehearsal=replace(rehearsal,` if ((qa_created));then docker rm -f "$QA" >/dev/null || true;fi`,
` if ((rc&&qa_created));then echo '--- api tail';docker logs "$QA" 2>&1 | tail -40 || true;fi
 if ((qa_created));then docker rm -f "$QA" >/dev/null || true;fi`);
rehearsal=rehearsal.replaceAll('122-v2','122-v3').replaceAll('chat-avatar-content-122-v2','chat-avatar-content-122-v3');
writeFileSync(resolve(out,'rehearse-chat-avatar-content-122-v3.sh'),rehearsal);
let release=readFileSync(resolve(out,'release-chat-avatar-content-122-v2.sh'),'utf8');
release=release.replaceAll('chat-avatar-content-122-v2','chat-avatar-content-122-v3').replaceAll('CHAT_AVATAR_CONTENT_122_V2','CHAT_AVATAR_CONTENT_122_V3');
writeFileSync(resolve(out,'release-chat-avatar-content-122-v3.sh'),release);
const {unlinkSync}=(await import('node:fs'));
for(const name of ['release-chat-avatar-content-122-v2.sh','rehearse-chat-avatar-content-122-v2.sh']){
 const i=paths.indexOf(name);if(i>=0){paths.splice(i,1);unlinkSync(resolve(out,name));}
}
paths.push('release-chat-avatar-content-122-v3.sh','rehearse-chat-avatar-content-122-v3.sh');
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('CHAT_AVATAR_CONTENT_122_V3_READY');
