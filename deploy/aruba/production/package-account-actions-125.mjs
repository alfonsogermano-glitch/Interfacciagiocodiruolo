import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-account-actions-125');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-account-icons-124/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='7cf57aa2fd57b3c82239496dc04a575a43b735114e93a2e1fcd5528b2e5171e5')
 throw Error('UI124 baseline changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-account-icons-124/release-account-icons-124.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('hollowgate-api:chat-avatar-content-122','hollowgate-api:chat-avatar-content-122');
script=script.replaceAll('20261208-account-icons-124','20261208-account-actions-125')
 .replaceAll('hg-account-icons-124','hg-account-actions-125')
 .replaceAll('.account-icons-124.','.account-actions-125.')
 .replaceAll('release-account-icons-124.sh','release-account-actions-125.sh')
 .replaceAll('ACCOUNT_ICONS_124','ACCOUNT_ACTIONS_125');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-account-actions-125.sh" "$@"'))throw Error('Canonical launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-account-actions-125.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-account-actions-125.sh','vtt/index.html'];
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
console.log(`ACCOUNT_ACTIONS_125_READY index=${fresh} newAssets=${paths.length-2}`);
