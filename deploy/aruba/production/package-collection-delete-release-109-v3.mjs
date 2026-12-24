import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-delete-release-109-v3');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-collection-delete-release-109-v2',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
let script=readFileSync(resolve(out,'release-collection-delete-109-v2.sh'),'utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace("/app/src/character-claim-service.mjs | cut -d' ' -f1) == 80c01aa8c5733fbad1f0fd4adb0cc15c919a585960ce522c65728e6885870163",
 "/app/src/character-claim-service.mjs | cut -d' ' -f1) == f0dc7d58e944a774d1c7f6b40038b8881ca412d13cd54b55a4647e0819aa6576");
replace("/app/src/campaign-service.mjs | cut -d' ' -f1) == ce790632743f43333f461de9c50f99598eef366152dd79e0049a9ed405780d5b",
 "/app/src/campaign-service.mjs | cut -d' ' -f1) == 7f332bb9ce58bfa41a5d2778c6ed4d79151386087993eb7b3a1649510d5e04e3");
script=script.replaceAll('20261208-collection-delete-109-v2','20261208-collection-delete-109-v3')
 .replaceAll('hg-collection-delete-109-v2','hg-collection-delete-109-v3')
 .replaceAll('/releases/.collection-delete-109-v2.','/releases/.collection-delete-109-v3.')
 .replaceAll('release-collection-delete-109-v2.sh','release-collection-delete-109-v3.sh')
 .replaceAll('COLLECTION109_V2','COLLECTION109_V3');
writeFileSync(resolve(out,'release-collection-delete-109-v3.sh'),script);
unlinkSync(resolve(out,'release-collection-delete-109-v2.sh'));
paths.splice(paths.indexOf('release-collection-delete-109-v2.sh'),1,'release-collection-delete-109-v3.sh');
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('COLLECTION109_V3_READY canonical=/opt/hollowgate/releases/hg-collection-delete-109-v3');
