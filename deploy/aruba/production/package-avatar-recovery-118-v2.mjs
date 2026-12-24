import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-avatar-recovery-118-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-avatar-recovery-118',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
let rehearsal=readFileSync(resolve(out,'rehearse-avatar-recovery-118.sh'),'utf8');
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
// Deterministic, unique evidence name ($$ was lost by a replacement pattern).
rehearsal=rehearsal.replace(/^ID=.*$/m,()=>'ID="$(date -u +%Y%m%dT%H%M%SZ)-avatar118-$$"');
// Remove the check placed before the QA container and fixture.
const early=`docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c "UPDATE hollowgate_auth.users SET avatar_url='data:image/jpeg;base64,AAAA' WHERE id='a8500000-0000-4000-8000-000000000002'" > "$EVIDENCE/avatar-fixture.log" 2>&1
docker exec -i "$QA" node --input-type=module < "$ROOT/avatar118-http.mjs" > "$EVIDENCE/avatar-http.log" 2>&1
cat "$EVIDENCE/avatar-http.log"
`;
if(!rehearsal.includes(early))throw Error('Early avatar block changed');
rehearsal=rehearsal.replace(early,'');
// Run after the fixture and all authorized clone checks, before logs are collected.
const late='docker logs "$QA" > "$EVIDENCE/api.log" 2>&1';
rehearsal=replace(rehearsal,late,`docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c "UPDATE hollowgate_auth.users SET avatar_url='data:image/jpeg;base64,AAAA' WHERE id='a8500000-0000-4000-8000-000000000002'" > "$EVIDENCE/avatar-fixture.log" 2>&1
docker exec -i "$QA" node --input-type=module < "$ROOT/avatar118-http.mjs" > "$EVIDENCE/avatar-http.log" 2>&1
cat "$EVIDENCE/avatar-http.log"
${late}`);
writeFileSync(resolve(out,'rehearse-avatar-recovery-118-v2.sh'),rehearsal);
const releaseName='release-avatar-recovery-118.sh',releaseNew='release-avatar-recovery-118-v2.sh';
let release=readFileSync(resolve(out,releaseName),'utf8');
release=replace(release,'bash "$ROOT/rehearse-avatar-recovery-118.sh" --rehearse','bash "$ROOT/rehearse-avatar-recovery-118-v2.sh" --rehearse');
release=release.replaceAll('20261208-avatar-recovery-118','20261208-avatar-recovery-118-v2')
 .replaceAll('hg-avatar-recovery-118','hg-avatar-recovery-118-v2')
 .replaceAll('/releases/.avatar-recovery-118.','/releases/.avatar-recovery-118-v2.')
 .replaceAll('release-avatar-recovery-118.sh','release-avatar-recovery-118-v2.sh')
 .replaceAll('AVATAR_RECOVERY_118','AVATAR_RECOVERY_118_V2');
writeFileSync(resolve(out,releaseNew),release);
unlinkSync(resolve(out,releaseName));
unlinkSync(resolve(out,'rehearse-avatar-recovery-118.sh'));
for(const [from,to] of [[releaseName,releaseNew],['rehearse-avatar-recovery-118.sh','rehearse-avatar-recovery-118-v2.sh']])
 paths.splice(paths.indexOf(from),1,to);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('AVATAR_RECOVERY_118_V2_READY canonical=/opt/hollowgate/releases/hg-avatar-recovery-118-v2');
