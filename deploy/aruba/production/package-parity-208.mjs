// Immutable frontend-only release bundle for parity 208:
// portaled Aruba tooltips and lighter, smaller CLASSIFIED stamp on large photos.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-208');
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
if(sha(index)!=='1f9e20afae17663d676fd6fd4df7f3d487ba1bd1203301313a5018060705f9ad')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-CHOZSw_Q.js')||
   !index.toString().includes('/vtt/assets/index-B5CrC9Ai.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-CHOZSw_Q.js':'c873d86307e33f17896dd0d4d95b867ddf0e2e5c85095b6700d3cf654a8347c7',
 'dice3dRenderer-B8FMG4Pp.js':'7ed9a524384a073b36e26047d3c445fd20e6811f010f6ac7d7396dfeca8eb772',
 'index-B5CrC9Ai.css':'337cb864e5a8fd2bb7ddd385538e06d8887684f3a7aafc1bb988b77fe7b7aae0',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-208.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_208_READY files=${files.length} index=${sha(index)}`);
