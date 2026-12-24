import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-claimant-portal-89');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-claimant-avatar-88/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='89d0fb95e67fc88b4994997834374af3d3cd5d63686a977c7a3fdfbb442798ad')
 throw Error('UI88 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
let script=readFileSync('.local/hg-claimant-avatar-88/release-claimant-avatar-88.sh','utf8')
 .replaceAll('20261206-claimant-avatar-88','20261206-claimant-portal-89')
 .replaceAll('claimant-avatar-88','claimant-portal-89')
 .replaceAll('CLAIMANT_AVATAR_88','CLAIMANT_PORTAL_89')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`);
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-claimant-portal-89.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-claimant-portal-89.sh','vtt/index.html'];
// Transitive closure from the served index: a lazy chunk imported only by
// another chunk must still be shipped. Unreachable build files are excluded.
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const reachable=new Set();
while(pending.length){
 const name=pending.pop();
 if(reachable.has(name)||!available.has(name))continue;
 reachable.add(name);
 const source=readFileSync(build+'/assets/'+name,'utf8');
 for(const match of source.matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g)){
  if(available.has(match[1]))pending.push(match[1]);
 }
}
if(!reachable.size)throw Error('Empty asset closure');
for(const name of [...reachable].sort()){
 const bytes=readFileSync(build+'/assets/'+name);
 if(existsSync(prior+'/assets/'+name)){
  if(sha(bytes)!==sha(readFileSync(prior+'/assets/'+name)))throw Error('Asset hash collision: '+name);
  continue;
 }
 writeFileSync(resolve(out,'vtt/assets',name),bytes);
 paths.push('vtt/assets/'+name);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`CLAIMANT_PORTAL_89_READY index=${fresh} newAssets=${paths.length-2}`);
