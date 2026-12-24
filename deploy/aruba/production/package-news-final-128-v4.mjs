import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-final-128-v4');
if(existsSync(out))throw Error('Immutable release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-news-final-128-v3/vtt';
const old=sha(readFileSync(prior+'/index.html'));
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
let script=readFileSync('.local/hg-member-avatar-120/release-member-avatar-120.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('hollowgate-api:avatar-surfaces-119','hollowgate-api:news-restore-126');
replace('API baseline differs from 119','API baseline differs from 126');
script=script.replaceAll('20261208-member-avatar-120','20261209-news-final-128-v4')
 .replaceAll('hg-member-avatar-120','hg-news-final-128-v4')
 .replaceAll('.member-avatar-120.','.news-final-128-v4.')
 .replaceAll('release-member-avatar-120.sh','release-news-final-128-v4.sh')
 .replaceAll('MEMBER_AVATAR_120','NEWS_FINAL_128_V4');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-news-final-128-v4.sh" "$@"'))throw Error('Launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-news-final-128-v4.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-news-final-128-v4.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
}
for(const name of [...seen].sort()){
 const bytes=readFileSync(build+'/assets/'+name);
 if(existsSync(prior+'/assets/'+name)){
  if(sha(bytes)!==sha(readFileSync(prior+'/assets/'+name)))throw Error('Asset collision: '+name);
  continue;
 }
 writeFileSync(resolve(out,'vtt/assets',name),bytes);paths.push('vtt/assets/'+name);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`NEWS_FINAL_128_V4_READY index=${fresh}`);
