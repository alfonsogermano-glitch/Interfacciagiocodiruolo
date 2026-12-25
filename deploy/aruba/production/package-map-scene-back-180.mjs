// Immutable frontend bundle for Scene read-model fix and campaign back button.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-map-scene-back-180');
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
if(sha(index)!=='f26781f9905a973ceac72b35066c8d23178fdbd47feca34a39e7c40cd0dd80f0')
 throw Error('Unexpected index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BZZqIw1M.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected index contents');
write('vtt/index.html',index);
const assets={
 'index-BZZqIw1M.js':'6222ef47cd712d1d0f806e6138962c6173b101d657b7bff04cd4e0c8752c1a2a',
 'dice3dRenderer-DgOkoQZe.js':'4dd3bd64613594c7625c03a48e3b450ed6af4218e98bfbd304302adb91ca96d8',
};
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(build,'assets',name);
 if(!existsSync(path))throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-map-scene-back-180.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`MAP_SCENE_BACK_180_READY files=${files.length} index=${sha(index)}`);
