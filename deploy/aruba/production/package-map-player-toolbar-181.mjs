// Immutable frontend bundle for player map toolbar activation (release 181).
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-map-player-toolbar-181');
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
if(sha(index)!=='f428014eeebccfef5a66fab8057fb77de9a45fa6b53a56b49da1c9e53f5d6a9a')
 throw Error('Unexpected index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-Bx6dN3Iu.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected index contents');
write('vtt/index.html',index);
const assets={
 'index-Bx6dN3Iu.js':'50266075bef83d8902a1f713121971d19460788fdd22dfe1e676e0e8e3dd21a9',
 'dice3dRenderer-cVVXsY5s.js':'7b5ebb201069321720de0c37574731b6b9984ecccde6542e12e8726992b48370',
};
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(build,'assets',name);
 if(!existsSync(path))throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-map-player-toolbar-181.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`MAP_PLAYER_TOOLBAR_181_READY files=${files.length} index=${sha(index)}`);
