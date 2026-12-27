// Immutable frontend-only release bundle for parity 206:
// hidden CLASSIFIED stamp moved right of portrait, behind text at 82% opacity.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-206');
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
if(sha(index)!=='59b5a62c7bea725b64f9352a42ae60b89e7c3fa64bc552b7e23a08ea1356b959')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BwmF9arG.js')||
   !index.toString().includes('/vtt/assets/index-D-JEAZuQ.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-BwmF9arG.js':'722d72a6fbed0e4e3e0c57a8dc4fa8f38daac279cc6a50b4114175f248bcffa0',
 'dice3dRenderer-DkZ2tenF.js':'2169af8c6b8c22962979ce82420493c15f75f3c3a63cf4675e62855eb63b30dd',
 'index-D-JEAZuQ.css':'e3c324e5e2bb8cf420672ad7b5ef89d84f5771a0571f2c13b29427044be458d8',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-206.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_206_READY files=${files.length} index=${sha(index)}`);
