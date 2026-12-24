import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-tile-114');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-collection-usage-batch-113-v2/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='f796e6348ef2bbfdec5265ae6ff8d6b49bb55f8a20f6d0b6b2bc77d12b361a81')
 throw Error('UI113 baseline changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-collection-polish-112/release-collection-polish-112.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('hollowgate-api:collection-delete-109','hollowgate-api:collection-usage-113');
replace('API baseline differs from 109','API baseline differs from 113');
script=script.replaceAll('20261208-collection-polish-112','20261208-collection-tile-114')
 .replaceAll('hg-collection-polish-112','hg-collection-tile-114')
 .replaceAll('.collection-polish-112.','.collection-tile-114.')
 .replaceAll('release-collection-polish-112.sh','release-collection-tile-114.sh')
 .replaceAll('COLLECTION_POLISH_112','COLLECTION_TILE_114');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-collection-tile-114.sh" "$@"'))throw Error('Canonical launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-collection-tile-114.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-collection-tile-114.sh','vtt/index.html'];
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
console.log(`COLLECTION_TILE_114_READY index=${fresh} newAssets=${paths.length-2}`);
