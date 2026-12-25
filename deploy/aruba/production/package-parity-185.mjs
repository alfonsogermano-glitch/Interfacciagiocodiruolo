// Immutable production release bundle for parity 185 (API + additive SQL + VTT).
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-185b');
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
 '084_vtt_private_chat_avatars.sql',
 '085_vtt_campaign_trash_purge_item.sql',
 '086_vtt_dice_standard_styles.sql',
]) write(name,readFileSync('deploy/aruba/sql/'+name));

const build=resolve('deploy/aruba/dist/vtt-pilot');
const index=readFileSync(resolve(build,'index.html'));
if(sha(index)!=='45927296d5e4e70bc1f0310482dbab14dd7c6157dc6b8b7d1c41b1d5d4136412')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-B7Ajyd17.js')||
   !index.toString().includes('/vtt/assets/index-Bn03nO3z.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-B7Ajyd17.js':'54b4a056183d05af2e17f53f147d0d87d5ccb0bfe4c7b11819ad4cd61370acf5',
 'dice3dRenderer-CzhWCBf3.js':'5075e9963ad2f8a92229969a1c4bd9789ab25a3600179d12984587aa89377739',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}

write('release.sh',readFileSync('deploy/aruba/production/release-parity-185.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_185B_READY files=${files.length} api=${apiNames.length} tests=${testNames.length} index=${sha(index)}`);
