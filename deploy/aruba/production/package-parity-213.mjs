// Immutable frontend-only release bundle for parity 213:
// shift monster claw slashes slightly right inside the polaroid.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-213');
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
if(sha(index)!=='f95b38b39e64cf6e4782f7a90c3396758a77d19104e75efa4bd3a1e8102a75d3')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-eY0H7q_V.js')||
   !index.toString().includes('/vtt/assets/index-C7nNsdqp.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-eY0H7q_V.js':'960392a34147f29a02f5865f2b9c55d53af0f3e245954628e46842f552e4c087',
 'dice3dRenderer-DlM9TKLw.js':'4f456b6bca81c2ed0f17f089597d690352e31558f60f78d1d68b762e6a6d6f31',
 'index-C7nNsdqp.css':'7f323261334cdc43bf3dc4fdb81777aa696feb4bb5fe73d774aeac7bfd536802',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-213.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_213_READY files=${files.length} index=${sha(index)}`);
