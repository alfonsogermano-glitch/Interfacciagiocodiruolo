import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-same-tab-132');
if(existsSync(out))throw Error('Immutable release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-news-final-128-v5/vtt';
const old=sha(readFileSync(prior+'/index.html'));
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-member-avatar-120/release-member-avatar-120.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('hollowgate-api:avatar-surfaces-119','hollowgate-api:news-restore-126');
replace('API baseline differs from 119','API baseline differs from 126');
script=script.replaceAll('20261208-member-avatar-120','20261209-news-same-tab-132')
 .replaceAll('hg-member-avatar-120','hg-news-same-tab-132')
 .replaceAll('.member-avatar-120.','.news-same-tab-132.')
 .replaceAll('release-member-avatar-120.sh','release-news-same-tab-132.sh')
 .replaceAll('MEMBER_AVATAR_120','NEWS_SAME_TAB_132');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-news-same-tab-132.sh" "$@"'))throw Error('Launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-news-same-tab-132.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-news-same-tab-132.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
 writeFileSync(resolve(out,'vtt/assets/'+name),bytes);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`NEWS_SAME_TAB_132_READY index=${fresh} assets=${seen.size}`);
