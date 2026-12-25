// Immutable production release bundle for parity 193b (API + VTT, no SQL):
// owner remove-player route and Schede character/PNG/monster three-dot menus.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-193b');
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

const build=resolve('deploy/aruba/dist/vtt-pilot');
const index=readFileSync(resolve(build,'index.html'));
if(sha(index)!=='3b20127930d9ead8f928f6c15641d3a79647d3d43b79513bb502294addf2ee74')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-Ok2mP07D.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-Ok2mP07D.js':'35952b9e1f14f26a899cc27e66608741abe8b09d16776ef76cd3bc9879b34480',
 'dice3dRenderer-CAvD6rtN.js':'31c9810cf2e55f4be2c0039227fc85feb46682f9327c317cfd400a6509e3a4aa',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}

write('release.sh',readFileSync('deploy/aruba/production/release-parity-193b.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_193B_READY files=${files.length} api=${apiNames.length} tests=${testNames.length} index=${sha(index)}`);
