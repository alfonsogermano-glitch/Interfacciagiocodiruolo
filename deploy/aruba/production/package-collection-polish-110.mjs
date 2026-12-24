import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-polish-110');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-collection-delete-release-109-v4/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='c4c7dcc616facd07a456bccec3ad10bec428e977714eb02e16ecf634e4cc88c5')
 throw Error('UI109 baseline changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
// Reuse the verified UI-only release lineage: it never rebuilds the API or
// applies SQL, and it rolls back the index if the public hash does not match.
let script=readFileSync('.local/hg-branding-diagnostics-107/release-branding-diagnostics-107.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('hollowgate-api:portrait-presence-103','hollowgate-api:collection-delete-109');
replace("API baseline differs from 103","API baseline differs from 109");
script=script.replaceAll('20261207-branding-diagnostics-107','20261208-collection-polish-110')
 .replaceAll('hg-branding-diagnostics-107','hg-collection-polish-110')
 .replaceAll('.branding-diagnostics-107.','.collection-polish-110.')
 .replaceAll('release-branding-diagnostics-107.sh','release-collection-polish-110.sh')
 .replaceAll('BRANDING_DIAGNOSTICS_107','COLLECTION_POLISH_110');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-collection-polish-110.sh" "$@"'))throw Error('Canonical launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-collection-polish-110.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-collection-polish-110.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
}
if(!seen.size)throw Error('Asset closure empty');
for(const name of [...seen].sort()){
 const bytes=readFileSync(build+'/assets/'+name);
 if(existsSync(prior+'/assets/'+name)){
  if(sha(bytes)!==sha(readFileSync(prior+'/assets/'+name)))throw Error('Asset collision: '+name);
  continue;
 }
 writeFileSync(resolve(out,'vtt/assets',name),bytes);paths.push('vtt/assets/'+name);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`COLLECTION_POLISH_110_READY index=${fresh} newAssets=${paths.length-2}`);
