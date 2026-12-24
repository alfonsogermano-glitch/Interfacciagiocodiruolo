import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-final-128-v5');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-final-128-v4',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const from='release-news-final-128-v4.sh',to='release-news-final-128-v5.sh';
let s=readFileSync(resolve(out,from),'utf8')
 .replace(/^OLD=.*$/m,'OLD=dad42b91264435febdbefe9b107c128502dbe3699a3827db2200b97aaca9c0be')
 .replaceAll('20261209-news-final-128-v4','20261209-news-final-128-v5')
 .replaceAll('hg-news-final-128-v4','hg-news-final-128-v5')
 .replaceAll('/releases/.news-final-128-v4.','/releases/.news-final-128-v5.')
 .replaceAll('release-news-final-128-v4.sh','release-news-final-128-v5.sh')
 .replaceAll('NEWS_FINAL_128_V4','NEWS_FINAL_128_V5');
writeFileSync(resolve(out,to),s);unlinkSync(resolve(out,from));
paths.splice(paths.indexOf(from),1,to);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('NEWS_FINAL_128_V5_READY');
