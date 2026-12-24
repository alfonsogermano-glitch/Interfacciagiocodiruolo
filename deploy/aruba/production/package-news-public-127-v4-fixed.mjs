import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-public-127-v4-fixed');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-public-127-v4',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const from='release-news-public-127-v4.sh',to='release-news-public-127-v4-fixed.sh';
writeFileSync(resolve(out,to),readFileSync('deploy/aruba/production/release-news-public-127-v4.sh','utf8')
 .replaceAll('20261209-news-public-127-v4','20261209-news-public-127-v4-fixed')
 .replaceAll('NEWS_PUBLIC_127_V4','NEWS_PUBLIC_127_V4_FIXED'));
unlinkSync(resolve(out,from));paths.splice(paths.indexOf(from),1,to);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('NEWS_PUBLIC_127_V4_FIXED_READY');
