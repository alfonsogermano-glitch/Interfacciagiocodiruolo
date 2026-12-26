// Immutable frontend-only release bundle for parity 199:
// opaque token drag ghost and drag-time hover/selection lock.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-199');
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
if(sha(index)!=='8b3797bef53e8220d4b2e23ea06fa852ce95fb97c13c16070ad0e68a08c2dd86')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BK3HJI8V.js')||
   !index.toString().includes('/vtt/assets/index-CVFsYMNs.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-BK3HJI8V.js':'d557046dc572f988bca6465465dc1511d31cb62e472786ca19500caf10acbdfd',
 'dice3dRenderer-CYm7prMb.js':'7d0124837dd29fa6abbef0714916fa0e419ff27fa259428c45fe1b0ac9b748ee',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-199.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_199_READY files=${files.length} index=${sha(index)}`);
