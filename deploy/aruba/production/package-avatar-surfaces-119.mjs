import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-avatar-surfaces-119');
if(existsSync(out))throw Error('Immutable release exists');
const {cpSync}=await import('node:fs');
cpSync('.local/hg-avatar-recovery-118-v4',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync(dirname(resolve(out,name)),{recursive:true});
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
write('api-overlay/src/campaign-roster-service.mjs',readFileSync('apps/aruba-api/src/campaign-roster-service.mjs'));
write('068_vtt_roster_avatar.sql',readFileSync('deploy/aruba/sql/068_vtt_roster_avatar.sql'));
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
// Extend the authenticated avatar check with the roster surface.
let http=readFileSync(resolve(out,'avatar118-http.mjs'),'utf8');
http=replace(http,"assert.equal((await fetch(root+'/auth/me')).status,401);",
`const gm='__Host-hg_session='+'A'.repeat(43);
const roster=await fetch(root+'/vtt/campaigns/a8500000-0000-4000-8000-000000000003/roster',{headers:{cookie:gm}});
assert.equal(roster.status,200);
const member=(await roster.json()).members.find(m=>m.userId==='a8500000-0000-4000-8000-000000000002');
assert.equal(member.avatarUrl,expected);
assert.equal((await fetch(root+'/auth/me')).status,401);`);
http=http.replace('AVATAR118_CLONE_OK: recovered avatar in /auth/me and bootstrap, unauthenticated boundary',
 'AVATAR119_CLONE_OK: recovered avatar in /auth/me, bootstrap and owner roster, unauthenticated boundary');
write('avatar118-http.mjs',http);
// Rehearsal: only 068 is new on the clone (067 is already live).
let rehearsal=readFileSync(resolve(out,'rehearse-avatar-recovery-118-v4.sh'),'utf8');
rehearsal=replace(rehearsal,'hollowgate-api:collection-usage-113','hollowgate-api:avatar-recovery-118');
rehearsal=replace(rehearsal,'067_vtt_user_avatar_recovery.sql','068_vtt_roster_avatar.sql');
rehearsal=replace(rehearsal,'session-repository;do','session-repository campaign-roster-service;do');
rehearsal=rehearsal.replaceAll('-avatar118-$$','-roster119-$$');
write('rehearse-avatar-surfaces-119.sh',rehearsal);
// Release.
let release=readFileSync(resolve(out,'release-avatar-recovery-118-v4.sh'),'utf8');
release=replace(release,'hollowgate-api:collection-usage-113','hollowgate-api:avatar-recovery-118');
release=replace(release,'IMAGE=hollowgate-api:avatar-recovery-118','IMAGE=hollowgate-api:avatar-surfaces-119');
release=replace(release,'BASELINE=hollowgate-api:avatar-recovery-118-baseline','BASELINE=hollowgate-api:avatar-surfaces-119-baseline');
release=replace(release,"NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='hollowgate_auth' AND table_name='users' AND column_name='avatar_url')",
 "NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.pronamespace='hollowgate_vtt'::regnamespace AND p.proname='list_owned_campaign_roster' AND pg_get_function_result(p.oid) LIKE '%avatar_url%')");
release=replace(release,'067_vtt_user_avatar_recovery.sql','068_vtt_roster_avatar.sql');
release=replace(release,'migration067.log','migration068.log');
release=replace(release,'avatar column already installed','roster avatar already installed');
release=release.split('session-repository;do').join('session-repository campaign-roster-service;do');
release=release.replaceAll('20261208-avatar-recovery-118-v4','20261208-avatar-surfaces-119')
 .replaceAll('hg-avatar-recovery-118-v4','hg-avatar-surfaces-119')
 .replaceAll('/releases/.avatar-recovery-118-v4.','/releases/.avatar-surfaces-119.')
 .replaceAll('release-avatar-recovery-118-v4.sh','release-avatar-surfaces-119.sh')
 .replaceAll('rehearse-avatar-recovery-118-v4.sh','rehearse-avatar-surfaces-119.sh')
 .replaceAll('AVATAR_RECOVERY_118_V4','AVATAR_SURFACES_119');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
const old=sha(readFileSync('.local/hg-avatar-recovery-118-v4/vtt/index.html'));
if(old!=='4c9fcb0d873d85b2c04df7fd0fc0ccc603b82e67f198beaf73b9f70ce51d9caf')throw Error('UI118 changed');
release=release.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
write('vtt/index.html',index);
const available=new Set((await import('node:fs')).readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
 write('vtt/assets/'+name,bytes);
}
write('release-avatar-surfaces-119.sh',release);
for(const name of ['release-avatar-recovery-118-v4.sh','rehearse-avatar-recovery-118-v4.sh']){
 const i=paths.indexOf(name);
 if(i>=0){paths.splice(i,1);(await import('node:fs')).unlinkSync(resolve(out,name));}
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`AVATAR_SURFACES_119_READY index=${fresh}`);
