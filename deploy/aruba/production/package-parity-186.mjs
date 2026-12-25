// Immutable production release bundle for parity 186 (API + additive SQL + VTT).
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-186');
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

const srcDir=resolve('apps/aruba-api/src');
const apiNames=readdirSync(srcDir).filter(name=>name.endsWith('.mjs')).sort();
const manifest=[];
for(const name of apiNames){
 const bytes=readFileSync(resolve(srcDir,name));
 write('api-overlay/src/'+name,bytes);
 manifest.push(`${sha(bytes)}  ${name}`);
}
write('SRCSHA256',Buffer.from(manifest.join('\n')+'\n'));

const testDir=resolve('apps/aruba-api/test');
const testNames=readdirSync(testDir).filter(name=>name.endsWith('.test.mjs')).sort();
for(const name of testNames) write('api-overlay/test/'+name,readFileSync(resolve(testDir,name)));
write('api-overlay/package.json',readFileSync(resolve('apps/aruba-api/package.json')));
write('api-overlay/Dockerfile',`ARG HG_BASE_IMAGE
FROM \${HG_BASE_IMAGE}
COPY --chmod=0644 package.json /app/package.json
COPY --chmod=0644 src/ /app/src/
COPY --chmod=0644 test/ /app/test/
`);

for(const name of [
 '087_vtt_narrative_folders_and_actions.sql',
]) write(name,readFileSync('deploy/aruba/sql/'+name));

const build=resolve('deploy/aruba/dist/vtt-pilot');
const index=readFileSync(resolve(build,'index.html'));
if(sha(index)!=='4a5509ffc4ff37f26a7892dc5897a09a6205d2a3c998d9cd187d68d20f6b7739')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-5ln4LxLc.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-5ln4LxLc.js':'a02dd66d11ddced40c82a03a73325d52170e8d844cc34e1e5bc2443ff1ab41d3',
 'dice3dRenderer-DGcRAOjy.js':'d41374e9f9c182a5a65914502a2a952c0366316785a1f3a513d97d0e36c884c9',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}

write('release.sh',readFileSync('deploy/aruba/production/release-parity-186.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_186_READY files=${files.length} api=${apiNames.length} tests=${testNames.length} index=${sha(index)}`);
