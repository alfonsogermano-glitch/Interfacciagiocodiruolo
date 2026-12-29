// Immutable frontend-only release bundle for parity 212:
// lower monster claw slashes slightly inside the polaroid.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-212');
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
if(sha(index)!=='b8195945c1e7984f6bc68af2a0cc42f37b987ff8710e87d0d98e397dc65b22d2')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-DajT_3Hs.js')||
   !index.toString().includes('/vtt/assets/index-CUmom7ka.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-DajT_3Hs.js':'94bacb9364f42eff62500f92476a535bd3cf343d47a80c5157c9f25aa6d354d5',
 'dice3dRenderer-wxps_sQe.js':'7c9dcb9c6c1321332f806800338bf92488a60260dd2a32e976b3e8e12152dbc3',
 'index-CUmom7ka.css':'0b755a5b0707f2c38664a8ab3b12a5dd3ca5cfde68d7c721f45ee84e83f5bb2a',
 'monster-claw-slashes-Dq4yQzrZ.png':'7e014937a704a2d8321d8771290bb6f282727d0582cb7a2074b1dce762df994f',
 'classified-stamp-round-DQn1WEE4.png':'a534d88043b0c29c8ad46d332a58a676ca2810198fae442998ccc01064b1662d',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-parity-212.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_212_READY files=${files.length} index=${sha(index)}`);
