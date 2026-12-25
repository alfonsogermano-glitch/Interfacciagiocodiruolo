// Immutable frontend/auth/edge release bundle for parity 190b:
// campaign blank-screen fix and bare-domain routing.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-190b');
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
if(sha(index)!=='cdcca7372f8dc29219e47c3a2cb79b3ad8654261d5569a82476ed699801afd14')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BKaI41H0.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-BKaI41H0.js':'042777b58e5cc99a94ebb986b8fa7753ae535de50df6df57f297a83d52f55d86',
 'dice3dRenderer-Be7iFyCY.js':'0c86fd5660b0fdc33261076a2573ec1ebe7ad62704f898b0b36df74060d70235',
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
if(sha(auth)!=='be5778596b888735e77e9216efec9eff698885c3b3950bc68ebcc64aea9dad1d')
 throw Error('Unexpected auth app hash '+sha(auth));
write('auth/app.mjs',auth);
const caddy=readFileSync(resolve('deploy/aruba/production/Caddyfile-parity-190.candidate'));
if(sha(caddy)!=='9f420054c25d22f4eadcc8d59888b56360a97386d7f4f69c4ac4d860e78159d4')
 throw Error('Unexpected Caddyfile candidate hash '+sha(caddy));
write('Caddyfile.candidate',caddy);
write('release.sh',readFileSync('deploy/aruba/production/release-parity-190b.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_190B_READY files=${files.length} index=${sha(index)}`);
