// Immutable frontend bundle for the styled map upload dialog (release 179).
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-map-dialog-179');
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
if(sha(index)!=='d7731648a0848b5ceb8d7aa461aca54a526cbcece1b885680277d80df3fc1193')
 throw Error('Unexpected index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-DiPVaj_-.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected index contents');
write('vtt/index.html',index);
const assets={
 'index-DiPVaj_-.js':'757ce86b414ab007a57afd6ff92a78d91c807033fcaf949558e19d9e8fda49d9',
 'index-Bn03nO3z.css':'39537dd4f8c6e02706b480541b29c61f8df2bcb790862bd5ffef6dd587aa82f0',
 'dice3dRenderer-BuRTrqlJ.js':'70285ddb3275986fbe0b1dbd0191a6ddc842c6404e5422f5d9faf7e828065fdd',
};
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(build,'assets',name);
 if(!existsSync(path))throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-map-dialog-179.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`MAP_DIALOG_179_READY files=${files.length} index=${sha(index)}`);
