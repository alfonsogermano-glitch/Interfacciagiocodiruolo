import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-polish-112');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-collection-polish-111/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='b5426397b97cfd38da4caeaf67d5ba7c81dda352c00609c174b70dea17b0925c')
 throw Error('UI111 baseline changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-collection-polish-111/release-collection-polish-111.sh','utf8');
script=script.replaceAll('20261208-collection-polish-111','20261208-collection-polish-112')
 .replaceAll('hg-collection-polish-111','hg-collection-polish-112')
 .replaceAll('.collection-polish-111.','.collection-polish-112.')
 .replaceAll('release-collection-polish-111.sh','release-collection-polish-112.sh')
 .replaceAll('COLLECTION_POLISH_111','COLLECTION_POLISH_112');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-collection-polish-112.sh" "$@"'))throw Error('Canonical launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-collection-polish-112.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-collection-polish-112.sh','vtt/index.html'];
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
console.log(`COLLECTION_POLISH_112_READY index=${fresh} newAssets=${paths.length-2}`);
