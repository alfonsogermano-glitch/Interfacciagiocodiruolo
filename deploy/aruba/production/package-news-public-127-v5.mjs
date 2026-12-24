import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-public-127-v5');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-public-127-v4-fixed',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const from='release-news-public-127-v4-fixed.sh',to='release-news-public-127-v5.sh';
let s=readFileSync(resolve(out,from),'utf8')
 .replace('/opt/hollowgate/aruba-source/auth-preview/index.trial.html',
  '/opt/hollowgate/aruba-source/apps/aruba-auth-web/index.trial.html')
 .replaceAll('20261209-news-public-127-v4-fixed','20261209-news-public-127-v5')
 .replaceAll('NEWS_PUBLIC_127_V4_FIXED','NEWS_PUBLIC_127_V5');
writeFileSync(resolve(out,to),s);unlinkSync(resolve(out,from));
paths.splice(paths.indexOf(from),1,to);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('NEWS_PUBLIC_127_V5_READY');
