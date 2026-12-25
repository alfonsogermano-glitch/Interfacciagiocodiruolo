// Immutable production release bundle for parity 193 (API + VTT, no SQL):
// owner remove-player route and Schede character three-dot action menu.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-193');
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
if(sha(index)!=='8d72dfba31f81bb5b74cff499f08c73cd7d1091a635e09f20089791ff3ff7a7a')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-BHCB5-pe.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-BHCB5-pe.js':'d3e3c8269591681b8cda9dfabdc364def5611cc160309f52ba712a91562f163e',
 'dice3dRenderer-DIgk_TDR.js':'4fbdbbdb02f4874e6167d5da75e8d91a6b041741b18df68edfe9fd7226429017',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}

write('release.sh',readFileSync('deploy/aruba/production/release-parity-193.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_193_READY files=${files.length} api=${apiNames.length} tests=${testNames.length} index=${sha(index)}`);
