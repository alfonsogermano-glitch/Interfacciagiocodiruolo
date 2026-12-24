import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-final-128-v3');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-final-128-v2',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const from='release-news-final-128-v2.sh',to='release-news-final-128-v3.sh';
let s=readFileSync(resolve(out,from),'utf8')
 .replaceAll('hollowgate-api:chat-avatar-content-122','hollowgate-api:news-restore-126')
 .replaceAll('20261209-news-final-128-v2','20261209-news-final-128-v3')
 .replaceAll('hg-news-final-128-v2','hg-news-final-128-v3')
 .replaceAll('/releases/.news-final-128-v2.','/releases/.news-final-128-v3.')
 .replaceAll('release-news-final-128-v2.sh','release-news-final-128-v3.sh')
 .replaceAll('rehearse-news-final-128-v2.sh','rehearse-news-final-128-v3.sh')
 .replaceAll('NEWS_FINAL_128_V2','NEWS_FINAL_128_V3');
writeFileSync(resolve(out,to),s);unlinkSync(resolve(out,from));
paths.splice(paths.indexOf(from),1,to);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('NEWS_FINAL_128_V3_READY');
