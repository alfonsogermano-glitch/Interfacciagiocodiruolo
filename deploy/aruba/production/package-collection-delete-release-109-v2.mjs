import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-delete-release-109-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-collection-delete-release-109',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const previous='adf62eb22f66845693a2aabc33c1af18b9a741465584843c138cb330d16b96b8';
const live='80c01aa8c5733fbad1f0fd4adb0cc15c919a585960ce522c65728e6885870163';
let script=readFileSync(resolve(out,'release-collection-delete-109.sh'),'utf8');
if(!script.includes(`== ${previous}`))throw Error('Auth guard changed');
script=script.replace(`== ${previous}`,`== ${live}`)
 .replaceAll('20261208-collection-delete-109','20261208-collection-delete-109-v2')
 .replaceAll('hg-collection-delete-109','hg-collection-delete-109-v2')
 .replaceAll('/releases/.collection-delete-109.','/releases/.collection-delete-109-v2.')
 .replaceAll('release-collection-delete-109.sh','release-collection-delete-109-v2.sh')
 .replaceAll('COLLECTION109','COLLECTION109_V2');
writeFileSync(resolve(out,'release-collection-delete-109-v2.sh'),script);
unlinkSync(resolve(out,'release-collection-delete-109.sh'));
paths.splice(paths.indexOf('release-collection-delete-109.sh'),1,'release-collection-delete-109-v2.sh');
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('COLLECTION109_V2_READY canonical=/opt/hollowgate/releases/hg-collection-delete-109-v2');
