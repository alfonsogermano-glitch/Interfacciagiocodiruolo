// Immutable frontend bundle for verified player map actions and previews (release 184).
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-map-player-actions-184');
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
if(sha(index)!=='b2bdfd2755ea04d651808ad3b8b2611ef948d19a5ad150f8958adf6a538fcbef')
 throw Error('Unexpected index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-fXA2iT8F.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected index contents');
write('vtt/index.html',index);
const assets={
 'index-fXA2iT8F.js':'41f8bbe8f9fad30541a345c55e0ffce3e1e36c27daa3c0336203aae7e665c0f2',
 'dice3dRenderer-DHqrfobj.js':'4a1474b5e5002dba5d7bd3ee7173c31e6de77619a774882af6a08270c50445a3',
};
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(build,'assets',name);
 if(!existsSync(path))throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-map-player-actions-184.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`MAP_PLAYER_ACTIONS_184_READY files=${files.length} index=${sha(index)}`);
