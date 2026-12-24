import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-public-127-v3');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-public-127-v2',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const from='release-news-public-127-v2.sh',to='release-news-public-127-v3.sh';
let s=readFileSync(resolve(out,from),'utf8');
s=s.replace('AUTH=hollowgate-auth-staging-aruba-auth-staging-1','AUTH=hollowgate-staging-edge-caddy-1')
 .replaceAll('20261209-news-public-127-v2','20261209-news-public-127-v3')
 .replaceAll('NEWS_PUBLIC_127_V2','NEWS_PUBLIC_127_V3');
writeFileSync(resolve(out,to),s);unlinkSync(resolve(out,from));
paths.splice(paths.indexOf(from),1,to);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('NEWS_PUBLIC_127_V3_READY');
