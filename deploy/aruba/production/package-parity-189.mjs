// Immutable frontend-only release bundle for parity 189 (POI notes fix).
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-189');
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
if(sha(index)!=='69f977d7994703179fb1c6404e6e2db9a0efb11286a0392a8b6be9242430a407')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BgETMJ94.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-BgETMJ94.js':'d5d671b65afce57da1795705fa7af8604a5e2957f5e4c85b3ab0762f0cda30fc',
 'dice3dRenderer-BPyXU47M.js':'c95301bf6c934accb5e2bca263c67e8282b265e97fc98b56762bb8c66816e84f',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-parity-189.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_189_READY files=${files.length} index=${sha(index)}`);
