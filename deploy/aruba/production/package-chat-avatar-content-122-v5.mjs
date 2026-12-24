import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-chat-avatar-content-122-v5');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-chat-avatar-content-122-v4',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
// The route was wired but its service was not passed to the HTTP handler.
writeFileSync(resolve(out,'api-overlay/src/index.mjs'),readFileSync('apps/aruba-api/src/index.mjs'));
for(const [from,to] of [['release-chat-avatar-content-122-v4.sh','release-chat-avatar-content-122-v5.sh'],
 ['rehearse-chat-avatar-content-122-v4.sh','rehearse-chat-avatar-content-122-v5.sh']]){
 let text=readFileSync(resolve(out,from),'utf8').replaceAll('122-v4','122-v5').replaceAll('CHAT_AVATAR_CONTENT_122_V4','CHAT_AVATAR_CONTENT_122_V5');
 writeFileSync(resolve(out,to),text);unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('CHAT_AVATAR_CONTENT_122_V5_READY');
