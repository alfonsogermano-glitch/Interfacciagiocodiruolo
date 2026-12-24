import {readFileSync,writeFileSync,cpSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-usage-batch-113-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-collection-usage-batch-113',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const stale='80c01aa8c5733fbad1f0fd4adb0cc15c919a585960ce522c65728e6885870163';
const live='10f3402206df7acd19753c7b427d23d79989ddf920208644c5e62a7a6943e0c0';
for(const file of ['release-collection-usage-batch-113.sh','rehearse-collection-usage-113.sh']){
 let text=readFileSync(resolve(out,file),'utf8');
 if(!text.includes(stale))throw Error('Auth guard changed in '+file);
 text=text.replaceAll(stale,live)
  .replaceAll('20261208-collection-usage-batch-113','20261208-collection-usage-batch-113-v2')
  .replaceAll('hg-collection-usage-batch-113','hg-collection-usage-batch-113-v2')
  .replaceAll('/releases/.collection-usage-batch-113.','/releases/.collection-usage-batch-113-v2.')
  .replaceAll('release-collection-usage-batch-113.sh','release-collection-usage-batch-113-v2.sh')
  .replaceAll('rehearse-collection-usage-113.sh','rehearse-collection-usage-113-v2.sh')
  .replaceAll('COLLECTION_USAGE_113','COLLECTION_USAGE_113_V2');
 const next=file.replace('113','113-v2').replace('.sh','.sh');
 writeFileSync(resolve(out,next),text);
 paths.splice(paths.indexOf(file),1,next);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('COLLECTION113_V2_READY canonical=/opt/hollowgate/releases/hg-collection-usage-batch-113-v2');
