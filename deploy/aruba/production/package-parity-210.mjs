// Immutable frontend-only release bundle for parity 210:
// cleaned transparent version of user-provided graffi.webp for monster cards.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-210');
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
if(sha(index)!=='9601f05c4d14aacd51e02fea3a46a6a8693a3fc8c53a8c01902ac09e40f1d834')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BvDeNh9v.js')||
   !index.toString().includes('/vtt/assets/index-8_CTcxc_.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-BvDeNh9v.js':'312c2448c4b527c451c1fbee77f4e1a8d2d62741d9816df30bb68af41bc93ed8',
 'dice3dRenderer-DRAzabYb.js':'d8f9c42e4188cf02472a72a2aa3c4c9a81d01da808d5d865f03bc4ac82b350bf',
 'index-8_CTcxc_.css':'56aaa0a7935b1958b236841b2b820da86d13da50520eda0ce3e17e1e31fda3e6',
 'monster-claw-slashes-ChLwZEsu.png':'e300aae8ca59f3601a32ddb4f800a39599fa2c672972c8a1dba4066866394b38',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-210.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_210_READY files=${files.length} index=${sha(index)}`);
