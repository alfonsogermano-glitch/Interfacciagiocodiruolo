import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-chat-avatar-content-122-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-chat-avatar-content-122',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const pairs=[['release-chat-avatar-content-122.sh','release-chat-avatar-content-122-v2.sh'],
 ['rehearse-chat-avatar-content-122.sh','rehearse-chat-avatar-content-122-v2.sh']];
for(const [from,to] of pairs){
 let text=readFileSync(resolve(out,from),'utf8');
 const stale='e526b668d89983aa8627919092c66f05c68aa52d54a2100e88a5ec4a1a662fa9';
 if(!text.includes(stale))throw Error('Chat guard changed');
 text=text.replaceAll(stale,'1638ed4d7f55c95f738d6b6b6e3683bfdc054424d1af69450cd98ef3ad4d82f2');
 text=text.replaceAll('20261208-chat-avatar-content-122','20261208-chat-avatar-content-122-v2')
  .replaceAll('hg-chat-avatar-content-122','hg-chat-avatar-content-122-v2')
  .replaceAll('/releases/.chat-avatar-content-122.','/releases/.chat-avatar-content-122-v2.')
  .replaceAll('release-chat-avatar-content-122.sh','release-chat-avatar-content-122-v2.sh')
  .replaceAll('rehearse-chat-avatar-content-122.sh','rehearse-chat-avatar-content-122-v2.sh')
  .replaceAll('CHAT_AVATAR_CONTENT_122','CHAT_AVATAR_CONTENT_122_V2');
 writeFileSync(resolve(out,to),text);unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('CHAT_AVATAR_CONTENT_122_V2_READY');
