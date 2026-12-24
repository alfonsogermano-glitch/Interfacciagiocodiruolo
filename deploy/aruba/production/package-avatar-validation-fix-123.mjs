import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-avatar-validation-fix-123');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-member-avatar-120/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='32ac8cf5b331f50f67ed8a7e7bed312ca2bcf0475ff9408a19bf1600afb15a00')
 throw Error('UI122 baseline changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-member-avatar-120/release-member-avatar-120.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('hollowgate-api:avatar-surfaces-119','hollowgate-api:chat-avatar-content-122');
replace('API baseline differs from 119','API baseline differs from 122');
script=script.replaceAll('20261208-member-avatar-120','20261208-avatar-validation-fix-123')
 .replaceAll('hg-member-avatar-120','hg-avatar-validation-fix-123')
 .replaceAll('.member-avatar-120.','.avatar-validation-fix-123.')
 .replaceAll('release-member-avatar-120.sh','release-avatar-validation-fix-123.sh')
 .replaceAll('MEMBER_AVATAR_120','AVATAR_VALIDATION_FIX_123');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-avatar-validation-fix-123.sh" "$@"'))throw Error('Canonical launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-avatar-validation-fix-123.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-avatar-validation-fix-123.sh','vtt/index.html'];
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
console.log(`AVATAR_VALIDATION_FIX_123_READY index=${fresh} newAssets=${paths.length-2}`);
