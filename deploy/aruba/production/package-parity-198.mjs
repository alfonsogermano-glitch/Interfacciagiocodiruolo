// Immutable frontend-only release bundle for parity 198:
// original pointer drag + TokenDragGhost + map drop in Schede list and details.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-198');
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
if(sha(index)!=='3273731056df4ad457e7dfca5ecb2367a686569f2fbe64c6b6f6f8b4e8900e80')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-n5eIztYz.js')||
   !index.toString().includes('/vtt/assets/index-BJG8-lzN.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-n5eIztYz.js':'59c193cbddafe910e7efd0d169b0a28f585ab8ebefcc42eff8a7d66e5d31a98f',
 'dice3dRenderer-VYAhVw3R.js':'73b33d88e74fdcfb832e0654324193055d8af870a7cdc4e90264496270c4ba4b',
 'index-BJG8-lzN.css':'66a55fd5a957ea49d6d5229760fb1b69fac705c880151660694b03eedcbf9646',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-parity-198.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_198_READY files=${files.length} index=${sha(index)}`);
