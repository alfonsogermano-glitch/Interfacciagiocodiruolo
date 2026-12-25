// Immutable frontend bundle for secret player dice delivery (release 183).
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-map-secret-dice-183');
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
if(sha(index)!=='c0a47350642fa6f963c9ad9a18a0216040dad9654ecbe78c675c9eb3ac357a04')
 throw Error('Unexpected index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-DL-Tk47J.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected index contents');
write('vtt/index.html',index);
const assets={
 'index-DL-Tk47J.js':'9572b82ad78e0afbb7aa5a7dbbb53d68ad2fad82500df55fbda9e5943a7994c2',
 'dice3dRenderer-Dc3Q89bj.js':'ae1a488021e65d7ceffe98c8e9bcb9469f70e9c13a7201f72af8f64572512b54',
};
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(build,'assets',name);
 if(!existsSync(path))throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-map-secret-dice-183.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`MAP_SECRET_DICE_183_READY files=${files.length} index=${sha(index)}`);
