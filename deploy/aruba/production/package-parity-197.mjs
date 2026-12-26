// Immutable frontend-only release bundle for parity 197:
// restore original disabled-button behavior on sheets and fix Phosphor stars.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-197');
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
if(sha(index)!=='63a91b00005e8513e2ca598cfc15598d72ccc5ff2da885f84f0b05de67b4b84c')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-06ta5USN.js')||
   !index.toString().includes('/vtt/assets/index-BxjHu79v.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-06ta5USN.js':'63ce9df02b17c3def12f1ebc166fd09a7fc22f190f54c87b4cfaffa5065807a8',
 'dice3dRenderer-741786WL.js':'bcb0d2afe850a68e111bd7d13372978ce6b8886abca4e8820662a429a486fed7',
 'index-BxjHu79v.css':'ba6872b0700e3290083bd3972e65bd155b5c446d7e961cfaf6d36142c6a105d5',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-parity-197.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_197_READY files=${files.length} index=${sha(index)}`);
