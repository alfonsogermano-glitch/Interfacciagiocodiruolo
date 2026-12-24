import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-public-127-v7');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-public-127-v6',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const from='release-news-public-127-v6.sh',to='release-news-public-127-v7.sh';
let s=readFileSync(resolve(out,from),'utf8');
s=s.replace("'COPY ../../apps/aruba-auth-web/index.trial.html /srv/auth-preview/index.trial.html\\n'",
 "'COPY index.trial.html /srv/auth-preview/index.trial.html\\n'");
s=s.replace("docker build --pull=false -t \"$IMAGE\"",
 "cp -a /opt/hollowgate/aruba-source/apps/aruba-auth-web/index.trial.html \"$BASE/index.trial.html\"\ndocker build --pull=false -t \"$IMAGE\"");
s=s.replaceAll('20261209-news-public-127-v6','20261209-news-public-127-v7')
 .replaceAll('NEWS_PUBLIC_127_V6','NEWS_PUBLIC_127_V7');
writeFileSync(resolve(out,to),s);unlinkSync(resolve(out,from));
paths.splice(paths.indexOf(from),1,to);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('NEWS_PUBLIC_127_V7_READY');
