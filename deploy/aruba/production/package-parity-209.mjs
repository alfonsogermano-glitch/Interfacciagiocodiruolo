// Immutable frontend-only release bundle for parity 209:
// 1px accent hover line on Schede panel/sidebar resize handles.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-209');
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
if(sha(index)!=='6e046166a8df3a8fef353a3c0d4d4ec7bfe412372d98a80da104c736e88e5503')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-D7F58ncS.js')||
   !index.toString().includes('/vtt/assets/index-8_CTcxc_.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-D7F58ncS.js':'f7b083cb50183b0192b566c0b276a9050935b911c960a1f59cc12c84503e8a5a',
 'dice3dRenderer-CW58eYcV.js':'ba28d7ab73ed8f3e08a94164c891716c9de80deada1f292f21c126f5c35fa113',
 'index-8_CTcxc_.css':'56aaa0a7935b1958b236841b2b820da86d13da50520eda0ce3e17e1e31fda3e6',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-209.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_209_READY files=${files.length} index=${sha(index)}`);
