// Immutable production release bundle for parity 188b (API + additive SQL + VTT).
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-188b');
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
 '089_vtt_catalog_media_delete_and_notes_order.sql',
]) write(name,readFileSync('deploy/aruba/sql/'+name));

const build=resolve('deploy/aruba/dist/vtt-pilot');
const index=readFileSync(resolve(build,'index.html'));
if(sha(index)!=='e804333a7f14e6e1a72314879483bbedd7d04ffc32b69c0b6563cc4a6100b1bc')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-C0T5MVjq.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-C0T5MVjq.js':'3337d983d51a0a31788966cd21aebc3f7a8ecd4fa2255dccd6b4d0eb5951b2c2',
 'dice3dRenderer-DS46VXlU.js':'bcd04b92f5aef3e1cfc1645f40a7dfd0b5916d11fcc3199a09967952323ab302',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}

write('release.sh',readFileSync('deploy/aruba/production/release-parity-188b.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_188B_READY files=${files.length} api=${apiNames.length} tests=${testNames.length} index=${sha(index)}`);
