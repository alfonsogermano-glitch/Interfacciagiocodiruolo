// Immutable frontend-only release bundle for parity 218:
// inactive tags have no hover effect/pointer; uniform stacked-tag gap.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-218');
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
if(sha(index)!=='1c2ee3cb97f46e5fad6e91fa95d1e3ced5b42cf480fb66ca8af47ff39c716373')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-1y-fKNEx.js')||
   !index.toString().includes('/vtt/assets/index-CsCaJy8w.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-1y-fKNEx.js':'cc2b1257b66a7a287f6a476272e36b47a4e4abb519fbe695b3fc919d32644348',
 'dice3dRenderer-CMMLvqTd.js':'307e750e2edfa2895d79671536579ce8182e7a8bf570cb80827a239072592d54',
 'index-CsCaJy8w.css':'64c516d8e37e255eae12095fccf7ff9f7c58b31cc6313889c682f4316e7ef71b',
 'Impact Label Reversed-COHYdksQ.ttf':'a902e1c04839e714693b2c678f72b46da781fb86a9a64e23fe2f16f977ba6ae3',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-218.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_218_READY files=${files.length} index=${sha(index)}`);
