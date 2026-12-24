import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-avatar-recovery-118-v3');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-avatar-recovery-118-v2',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
// The rehearsal still exercises the collection HTTP contract; restore the
// helper that an earlier packaging step removed by mistake.
const helper=readFileSync('.local/hg-collection-delete-rehearsal-109/collection109-http.mjs');
writeFileSync(resolve(out,'collection109-http.mjs'),helper);
if(!paths.includes('collection109-http.mjs'))paths.push('collection109-http.mjs');
const pairs=[['release-avatar-recovery-118-v2.sh','release-avatar-recovery-118-v3.sh'],
 ['rehearse-avatar-recovery-118-v2.sh','rehearse-avatar-recovery-118-v3.sh']];
for(const [from] of pairs){
 let text=readFileSync(resolve(out,from),'utf8');
 text=text.replaceAll('20261208-avatar-recovery-118-v2','20261208-avatar-recovery-118-v3')
  .replaceAll('hg-avatar-recovery-118-v2','hg-avatar-recovery-118-v3')
  .replaceAll('/releases/.avatar-recovery-118-v2.','/releases/.avatar-recovery-118-v3.')
  .replaceAll('release-avatar-recovery-118-v2.sh','release-avatar-recovery-118-v3.sh')
  .replaceAll('rehearse-avatar-recovery-118-v2.sh','rehearse-avatar-recovery-118-v3.sh')
  .replaceAll('AVATAR_RECOVERY_118_V2','AVATAR_RECOVERY_118_V3');
 const to=pairs.find(p=>p[0]===from)[1];
 writeFileSync(resolve(out,to),text);unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('AVATAR_RECOVERY_118_V3_READY canonical=/opt/hollowgate/releases/hg-avatar-recovery-118-v3');
