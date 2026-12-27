// Immutable frontend-only release bundle for parity 207:
// round CLASSIFIED stamps everywhere + palette-styled "Nascosto" tooltip.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-207');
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
if(sha(index)!=='9edf0f43471f5063906a8cf5c0234214771a86dc02dd48bb00a29aa942a5ce3a')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-DwBzSwun.js')||
   !index.toString().includes('/vtt/assets/index-Cvr612-T.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-DwBzSwun.js':'fd0e9e080f8f68b9c84512a07dc4c975c67f4fd38eef7a497012f6b13d7529de',
 'dice3dRenderer-b5dou4zY.js':'6586f5e37042d07bb530eb1e5c169853a0c333de7bdbad517fdbbc3d3a32cff1',
 'index-Cvr612-T.css':'af6ff622790b1d4bd6c7153a1706e93c419d00e4eef4ef31038c6f847681107f',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-207.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_207_READY files=${files.length} index=${sha(index)}`);
