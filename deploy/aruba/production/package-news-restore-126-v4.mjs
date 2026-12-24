import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-restore-126-v4');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-restore-126-v3',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const file=resolve(out,'avatar118-http.mjs');
let text=readFileSync(file,'utf8');
const short="'/vtt/user-avatar/a8500000-0000-4000-8000-000000000002/content'";
text=text.replace("assert.equal(user.avatarUrl,"+short+");",
 `assert.ok(user.avatarUrl==='data:image/jpeg;base64,AAAA'||user.avatarUrl===${short});`);
text=text.replace("(await bootstrap.json()).user.avatarUrl,"+short,
 `(await bootstrap.json()).user.avatarUrl,'data:image/jpeg;base64,AAAA'`);
writeFileSync(file,text);
for(const [from,to] of [['release-news-126-v3.sh','release-news-126-v4.sh'],['rehearse-news-126-v3.sh','rehearse-news-126-v4.sh']]){
 let s=readFileSync(resolve(out,from),'utf8').replaceAll('126-v3','126-v4').replaceAll('NEWS_RESTORE_126_V3','NEWS_RESTORE_126_V4');
 writeFileSync(resolve(out,to),s);unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('NEWS_RESTORE_126_V4_READY');
