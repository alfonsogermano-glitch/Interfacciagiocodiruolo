import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-chat-avatar-content-122-v4');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-chat-avatar-content-122-v3',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
let rehearsal=readFileSync(resolve(out,'rehearse-chat-avatar-content-122-v3.sh'),'utf8');
const marker='docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c "UPDATE hollowgate_auth.users SET avatar_url';
if(!rehearsal.includes(marker))throw Error('Avatar block changed');
rehearsal=rehearsal.replace(marker,`echo '--- running modules'
docker exec "$QA" sha256sum /app/src/index.mjs /app/src/auth-http.mjs /app/src/user-avatar-service.mjs /app/src/campaign-roster-service.mjs || true
${marker}`);
rehearsal=rehearsal.replaceAll('122-v3','122-v4').replaceAll('chat-avatar-content-122-v3','chat-avatar-content-122-v4');
writeFileSync(resolve(out,'rehearse-chat-avatar-content-122-v4.sh'),rehearsal);
let release=readFileSync(resolve(out,'release-chat-avatar-content-122-v3.sh'),'utf8')
 .replaceAll('chat-avatar-content-122-v3','chat-avatar-content-122-v4').replaceAll('CHAT_AVATAR_CONTENT_122_V3','CHAT_AVATAR_CONTENT_122_V4');
writeFileSync(resolve(out,'release-chat-avatar-content-122-v4.sh'),release);
for(const name of ['release-chat-avatar-content-122-v3.sh','rehearse-chat-avatar-content-122-v3.sh']){
 const i=paths.indexOf(name);if(i>=0){paths.splice(i,1);unlinkSync(resolve(out,name));}
}
paths.push('release-chat-avatar-content-122-v4.sh','rehearse-chat-avatar-content-122-v4.sh');
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('CHAT_AVATAR_CONTENT_122_V4_READY');
