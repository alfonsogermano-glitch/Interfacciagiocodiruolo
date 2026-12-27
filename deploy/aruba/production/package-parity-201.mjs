// Immutable frontend-only release bundle for parity 201:
// Campaign-style bold Phosphor hidden badge in Schede list and sheet.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-201');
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
if(sha(index)!=='a6f3948745a880caf3acdba69542da080a57010ddcab18ef90dcb4a040e3f5e7')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-DzH0D-_x.js')||
   !index.toString().includes('/vtt/assets/index-CVFsYMNs.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-DzH0D-_x.js':'fa19acc9c12f0604a6b05a7f3b5c07b499cfdfb5657fe3f711ab9cc6c54728a0',
 'dice3dRenderer-DbUaqfvs.js':'c82f1bda00ee9848c57e2939748ce48e8a543e253fcca3047e7cb4a1c0e6918c',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-201.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_201_READY files=${files.length} index=${sha(index)}`);
