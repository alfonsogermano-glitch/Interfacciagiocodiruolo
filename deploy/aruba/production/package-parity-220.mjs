// Immutable frontend-only release bundle for parity 220:
// rebalanced spacing above/below masking-tape section titles.
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-parity-220');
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
if(sha(index)!=='19862339a77d833f6dcc8fcc88a0cb8040e99b76ad5f7a3e800a402a780a6a2a')
 throw Error('Unexpected VTT index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-atk7PuC7.js')||
   !index.toString().includes('/vtt/assets/index-ChJXyXXv.css'))
 throw Error('Unexpected VTT index contents');
write('vtt/index.html',index);
const assets={
 'index-atk7PuC7.js':'166071d6cc481fe299d6d21494295342aace21c1a96ede9f1c3846a90cfaa853',
 'dice3dRenderer-BokhW2tq.js':'a044d8f6a4e86b67a4c8a48e8bc66c494232392ed846bb1dce1afc351a65f421',
 'index-ChJXyXXv.css':'bbd8930b8a23f761f85d87038c732a69c6058d889484b0b19da97cbd1210d734',
 'tape-01-C7Im8lZm.png':'fc36147a627754e64659cc7f17f69b2758b0ed22c7a97f9c51d3ebd6b1716f9b',
 'tape-02-8J3h8Qbf.png':'824a02c6c2f16520015d4b7ad13c5d6869b524cefaff00a594c311bcc4ef95fa',
 'tape-03-KHbSOtH7.png':'ded9ce1baacebe583fd41ae60fee58592ac65602a9200acfb3cdd6c17e635c22',
 'tape-04-B6bMQoYF.png':'169b0d09455dbcd671a88e5e33eb7e0641da2df083d08723f9ea3f632b70831f',
 'tape-05-BQh8Uc6M.png':'c07900a3ba0a4d6a04fc98b677d779dc5f78521d672a4755c93ec806841e2e4c',
 'tape-06-Cu-wYmy6.png':'107e5b062e2712610a9110ff601d9e31b9e5c699366306f02bedde1e51281241',
 'tape-07-CU4sIxTB.png':'fd159ac62f85ba78e84fb2719c347ec2f61ffb8f96064552c9734c42306886ac',
 'tape-08-C1CB0rUf.png':'a48f8e1bb669cf30cb0a8c3242918646045293a44fce2367408bd0c993c22a32',
 'tape-09-BWfFCHuH.png':'cb5faf9dc2282226b58979a94c01690e18ed22371eed5308b4edd745b3f73897',
 'tape-10-BdPZfCkS.png':'30f651ffc16c46f4c8459802023df213c076ecfc2f95b0a21287fb4341913168',
 'Impact Label Reversed-COHYdksQ.ttf':'a902e1c04839e714693b2c678f72b46da781fb86a9a64e23fe2f16f977ba6ae3',
 'monster-claw-slashes-Dq4yQzrZ.png':'7e014937a704a2d8321d8771290bb6f282727d0582cb7a2074b1dce762df994f',
 'classified-stamp-round-DQn1WEE4.png':'a534d88043b0c29c8ad46d332a58a676ca2810198fae442998ccc01064b1662d',
};
const assetDir=resolve(build,'assets');
for(const [name,expected] of Object.entries(assets)){
 const path=resolve(assetDir,name);
 if(!existsSync(path)||!statSync(path).isFile())throw Error('Missing build asset '+name);
 const bytes=readFileSync(path);
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('release.sh',readFileSync('deploy/aruba/production/release-parity-220.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PARITY_220_READY files=${files.length} index=${sha(index)}`);
