import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-delete-release-109-v4');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-collection-delete-release-109-v3',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
// The apply step runs the same authenticated clone rehearsal inside the
// release. Keep the 109-consistent script and its HTTP checks, not the stale
// 108 copies inherited from the packaging lineage.
const rehearsal='.local/hg-collection-delete-rehearsal-109';
writeFileSync(resolve(out,'rehearse-collection-delete-109.sh'),readFileSync(resolve(rehearsal,'rehearse-collection-delete-109.sh')));
if(!paths.includes('rehearse-collection-delete-109.sh'))paths.push('rehearse-collection-delete-109.sh');
writeFileSync(resolve(out,'collection109-http.mjs'),readFileSync(resolve(rehearsal,'collection109-http.mjs')));
if(!paths.includes('collection109-http.mjs'))paths.push('collection109-http.mjs');
let script=readFileSync(resolve(out,'release-collection-delete-109-v3.sh'),'utf8');
script=script.replaceAll('20261208-collection-delete-109-v3','20261208-collection-delete-109-v4')
 .replaceAll('hg-collection-delete-109-v3','hg-collection-delete-109-v4')
 .replaceAll('/releases/.collection-delete-109-v3.','/releases/.collection-delete-109-v4.')
 .replaceAll('release-collection-delete-109-v3.sh','release-collection-delete-109-v4.sh')
 .replaceAll('COLLECTION109_V3','COLLECTION109_V4');
writeFileSync(resolve(out,'release-collection-delete-109-v4.sh'),script);
unlinkSync(resolve(out,'release-collection-delete-109-v3.sh'));
paths.splice(paths.indexOf('release-collection-delete-109-v3.sh'),1,'release-collection-delete-109-v4.sh');
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('COLLECTION109_V4_READY canonical=/opt/hollowgate/releases/hg-collection-delete-109-v4');
