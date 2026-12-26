// Immutable frontend-only release bundle for parity 200:
// detail-sheet portrait drags remain token-only over the list column.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-200');
if(existsSync(out))throw Error('Immutable release directory already exists');
mkdirSync(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const files=[];
function write(name,bytes){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);
 files.push(name);
}
const build=resolve('deploy/aruba/dist/vtt-pilot');
const index=readFileSync(resolve(build,'index.html'));
if(sha(index)!=='f9052c13e3b1dd3c4ef5e31102481e837d85f9c2323518a258e28ec03a51d05c')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-CTiD9N4k.js')||
   !index.toString().includes('/vtt/assets/index-CVFsYMNs.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-CTiD9N4k.js':'cdd39263010c3300c172bd4660bdb64c7831d337d90c81a20d04687b241e967b',
 'dice3dRenderer-B6-hJ0B2.js':'4a7241fbd562c61458a510903bcfd7f0a46f0a3c2fd7fdac99510ffad0e104cd',
 'index-CVFsYMNs.css':'9f0d1190252a841a8894a84dbe8d6c9603c493161134671af73ce71c589b6900',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-parity-200.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_200_READY files=${files.length} index=${sha(index)}`);
