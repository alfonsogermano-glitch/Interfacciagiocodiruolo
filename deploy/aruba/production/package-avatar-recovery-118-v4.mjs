import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-avatar-recovery-118-v4');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-avatar-recovery-118-v3',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
// Column-level runtime grant is part of the recovered migration; without it
// the authenticated session lookup fails on the new avatar_url column.
writeFileSync(resolve(out,'067_vtt_user_avatar_recovery.sql'),
 readFileSync('deploy/aruba/sql/067_vtt_user_avatar_recovery.sql'));
const pairs=[['release-avatar-recovery-118-v3.sh','release-avatar-recovery-118-v4.sh'],
 ['rehearse-avatar-recovery-118-v3.sh','rehearse-avatar-recovery-118-v4.sh']];
for(const [from,to] of pairs){
 let text=readFileSync(resolve(out,from),'utf8');
 text=text.replaceAll('20261208-avatar-recovery-118-v3','20261208-avatar-recovery-118-v4')
  .replaceAll('hg-avatar-recovery-118-v3','hg-avatar-recovery-118-v4')
  .replaceAll('/releases/.avatar-recovery-118-v3.','/releases/.avatar-recovery-118-v4.')
  .replaceAll('release-avatar-recovery-118-v3.sh','release-avatar-recovery-118-v4.sh')
  .replaceAll('rehearse-avatar-recovery-118-v3.sh','rehearse-avatar-recovery-118-v4.sh')
  .replaceAll('AVATAR_RECOVERY_118_V3','AVATAR_RECOVERY_118_V4');
 writeFileSync(resolve(out,to),text);unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('AVATAR_RECOVERY_118_V4_READY canonical=/opt/hollowgate/releases/hg-avatar-recovery-118-v4');
