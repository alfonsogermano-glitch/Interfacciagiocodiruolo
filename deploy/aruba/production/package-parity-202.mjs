// Immutable frontend-only release bundle for parity 202:
// compact Schede list badge and hidden badge on Personaggi PNG/monster cards.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-202');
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
if(sha(index)!=='d5af55706558078172d77f05e15a0269c8ba5fd188bd6f5844becdc77e49706e')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BeWAU5kU.js')||
   !index.toString().includes('/vtt/assets/index-CVFsYMNs.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-BeWAU5kU.js':'792883be55ef74c4f6633cac594108c6fa32cbdc165acaa8bec2db3251e9ada6',
 'dice3dRenderer-DagrjWkc.js':'d7618bf718e2408b570ade08b134e5d531d309b3ad4a2451d13025021a7d9aa3',
 'index-CVFsYMNs.css':'9f0d1190252a841a8894a84dbe8d6c9603c493161134671af73ce71c589b6900',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-parity-202.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_202_READY files=${files.length} index=${sha(index)}`);
