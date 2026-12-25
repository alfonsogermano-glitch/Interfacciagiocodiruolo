// Immutable frontend/auth release bundle for parity 191:
// explicit social account linking in settings and clearer OAuth failure guidance.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-191');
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
if(sha(index)!=='e96a53f2da4d5dd42999101d1518806715955123d9d538954fa1f773f5ed81ad')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-Dl3pqY2u.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-Dl3pqY2u.js':'9e0a7c8bd654c84783749c9294f1ff50f42e6d74922ac1ae88203d0184a99c6b',
 'dice3dRenderer-BpPbvkHo.js':'8237433a138c8ed2d0a0c98424772f80c0a014d51c3e50ef79aa576339a6c50d',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
const auth=readFileSync(resolve('apps/aruba-auth-web/app.mjs'));
if(sha(auth)!=='aecfa9dde9e572018cd69f7eff362bc478379a5c515103b42644b36488cc57af')
 throw Error('Unexpected auth app hash '+sha(auth));
write('auth/app.mjs',auth);
write('release.sh',readFileSync('deploy/aruba/production/release-parity-191.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_191_READY files=${files.length} index=${sha(index)}`);
