import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-chat-avatar-121-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-chat-avatar-121',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const pairs=[['release-chat-avatar-121.sh','release-chat-avatar-121-v2.sh'],
 ['rehearse-chat-avatar-121.sh','rehearse-chat-avatar-121-v2.sh']];
for(const [from,to] of pairs){
 let text=readFileSync(resolve(out,from),'utf8');
 text=text.replaceAll('hollowgate-api:avatar-recovery-118','hollowgate-api:avatar-surfaces-119')
  .replaceAll('20261208-chat-avatar-121','20261208-chat-avatar-121-v2')
  .replaceAll('hg-chat-avatar-121','hg-chat-avatar-121-v2')
  .replaceAll('/releases/.chat-avatar-121.','/releases/.chat-avatar-121-v2.')
  .replaceAll('release-chat-avatar-121.sh','release-chat-avatar-121-v2.sh')
  .replaceAll('rehearse-chat-avatar-121.sh','rehearse-chat-avatar-121-v2.sh')
  .replaceAll('CHAT_AVATAR_121','CHAT_AVATAR_121_V2');
 writeFileSync(resolve(out,to),text);unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('CHAT_AVATAR_121_V2_READY');
