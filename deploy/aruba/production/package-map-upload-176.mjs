// Immutable frontend-only production bundle for the chapter-map upload fix.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-map-upload-176');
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
if(sha(index)!=='0b098a4841458de72ad52fe283106458f00a231f529bd7a48a64c2832a75d9eb')
 throw Error('Unexpected index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-S1UP85HS.js')||
   !index.toString().includes('/vtt/assets/index-BN7BN5OV.css'))
 throw Error('Unexpected index contents');
write('vtt/index.html',index);
for(const name of ['index-S1UP85HS.js','dice3dRenderer-DuBDg-9K.js']){
 const path=resolve(build,'assets',name);
 if(!existsSync(path))throw Error('Missing build asset '+name);
 write('vtt/assets/'+name,readFileSync(path));
}
if(sha(readFileSync(resolve(build,'assets','index-S1UP85HS.js')))!=='d95205ca8e0595203eeb475619a0d37639836884fe9aa7cac987e3e8aca55ee0')
 throw Error('Unexpected JS hash');
write('release.sh',readFileSync('deploy/aruba/production/release-map-upload-176.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`MAP_UPLOAD_176_READY files=${files.length} index=${sha(index)}`);
