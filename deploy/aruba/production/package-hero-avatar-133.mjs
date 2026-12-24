import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-hero-avatar-133');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-news-same-tab-132/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='c3657e500225fe8a549995b8ed41bdf058e0b0de4d12d75f8b7374af3314abd7')
 throw Error('UI132 baseline changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-news-same-tab-132/release-news-same-tab-132.sh','utf8');
script=script.replaceAll('20261209-news-same-tab-132','20261209-hero-avatar-133')
 .replaceAll('hg-news-same-tab-132','hg-hero-avatar-133')
 .replaceAll('.news-same-tab-132.','.hero-avatar-133.')
 .replaceAll('release-news-same-tab-132.sh','release-hero-avatar-133.sh')
 .replaceAll('NEWS_SAME_TAB_132','HERO_AVATAR_133')
 .replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-hero-avatar-133.sh" "$@"'))throw Error('Launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-hero-avatar-133.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-hero-avatar-133.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
 writeFileSync(resolve(out,'vtt/assets/'+name),bytes);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`HERO_AVATAR_133_READY index=${fresh} assets=${seen.size}`);
