// Immutable frontend-only release bundle for parity 205:
// larger overhanging CLASSIFIED stamp with contour and shadow in Schede list.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-205');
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
if(sha(index)!=='e808fd07efa4d83ebf72929842cbe50ae5df7a6eb14b857d0984ddd3a12403d2')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BZqmhGBD.js')||
   !index.toString().includes('/vtt/assets/index-BjFmyG1y.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-BZqmhGBD.js':'0fdbd117ed7801ba4159a9d57ff375e803e2e8572382cee7b4e44092a9aa286e',
 'dice3dRenderer-D0yTSX6G.js':'2b3ca4eab195a733e4b46b6958d3c76e63bc9d4e3268cadc61946f6dc809ab79',
 'index-BjFmyG1y.css':'52dbce5486f25b60163532c647a0b7fd60d559d33d64617bb5d9a1fdf6dd1eda',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-205.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_205_READY files=${files.length} index=${sha(index)}`);
