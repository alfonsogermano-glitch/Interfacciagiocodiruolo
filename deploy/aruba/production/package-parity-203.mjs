// Immutable frontend-only release bundle for parity 203:
// CLASSIFIED hidden stamp, PNG key bottom-right, 3D claws, 3D C seal in list.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-203');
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
if(sha(index)!=='7aa8c5b365f9c65c39677b23f7c5f7e8373b9438dd0f17cbcd2a8ad3477d3b09')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-DCjbZ1PU.js')||
   !index.toString().includes('/vtt/assets/index-Bq5S46sE.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-DCjbZ1PU.js':'8b946daaba3015db7de29a98e25524d9ef23abd6a694935ffb197dcbbb9a8cb8',
 'dice3dRenderer-DiLOYeNw.js':'58d8b3f5b4dd2346bfd1fdfac63b0ec0659456d131a59c9c4dd4c3765f015cb8',
 'index-Bq5S46sE.css':'ce75e3bc9180ae9301540fec1658fb1d6d6cd8b9b3a9409e2c4bb34ab1476587',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-parity-203.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_203_READY files=${files.length} index=${sha(index)}`);
