// Immutable frontend-only release bundle for parity 217:
// consistent tag width on all cards regardless of wide corner actions.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-217');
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
if(sha(index)!=='3631c9ee38d0da884cee4ea16f5d9e9d1e82072290cd85d5bc2f972523c130ff')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-D3qyqaYJ.js')||
   !index.toString().includes('/vtt/assets/index-BuEogYIB.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-D3qyqaYJ.js':'f2b0209cee8227d67cf1a83850438438bf9bd7d601219cac3de03c872cf8ae0e',
 'dice3dRenderer-DDHiV0zJ.js':'de74fb8fdd9127be220086cd9ffb60cd97b7eecfaa3daefb2aa350bb790c05e8',
 'index-BuEogYIB.css':'c3926dcdc4e090036fbae62607ad6515b5ccca96f0f05d098cc1b4deaa264dff',
 'Impact Label Reversed-COHYdksQ.ttf':'a902e1c04839e714693b2c678f72b46da781fb86a9a64e23fe2f16f977ba6ae3',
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
write('release.sh',readFileSync('deploy/aruba/production/release-parity-217.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_217_READY files=${files.length} index=${sha(index)}`);
