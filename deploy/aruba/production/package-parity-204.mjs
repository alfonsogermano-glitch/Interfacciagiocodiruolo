// Immutable frontend-only release bundle for parity 204:
// Schede 36px hidden marker uses the provided round CLASSIFIED stamp.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-204');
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
if(sha(index)!=='8de4cc51e740911c9a89c738927f893b5b7d29003188b9b7e124e24471760782')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-B7xK040J.js')||
   !index.toString().includes('/vtt/assets/index-I1x5YXgQ.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-B7xK040J.js':'97a8195421e8eed4398ae723312c0c32ab4d81b2efaccef7d6f6b56ab46b6de6',
 'dice3dRenderer-OtdIzova.js':'6d5d23649e8422410a35934c45ea9709849aab73efdac74b788ef6f9555e23d6',
 'index-I1x5YXgQ.css':'e85d6d09016b097f270bb79501a2375ef33b23672fb88960b6e817c0de6dd4c1',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-204.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_204_READY files=${files.length} index=${sha(index)}`);
