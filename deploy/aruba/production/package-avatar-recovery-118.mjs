import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync,unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-avatar-recovery-118');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-collection-usage-batch-113-v2',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync(dirname(resolve(out,name)),{recursive:true});
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
write('api-overlay/src/session-repository.mjs',readFileSync('apps/aruba-api/src/session-repository.mjs'));
write('067_vtt_user_avatar_recovery.sql',readFileSync('deploy/aruba/sql/067_vtt_user_avatar_recovery.sql'));
write('avatar118-http.mjs',`
import assert from 'node:assert/strict';
if(!/^hg_realtime85_\\d+$/.test(process.env.PGDATABASE??''))throw Error('Clone only');
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const cookie='__Host-hg_session='+'B'.repeat(43);
const expected='data:image/jpeg;base64,AAAA';
const me=await fetch(root+'/auth/me',{headers:{cookie}});
assert.equal(me.status,200);
const user=(await me.json()).user;
assert.equal(user.avatarUrl,expected);
assert.equal(user.displayName.length>0,true);
const bootstrap=await fetch(root+'/vtt/bootstrap',{headers:{cookie}});
assert.equal(bootstrap.status,200);
assert.equal((await bootstrap.json()).user.avatarUrl,expected);
assert.equal((await fetch(root+'/auth/me')).status,401);
console.log('AVATAR118_CLONE_OK: recovered avatar in /auth/me and bootstrap, unauthenticated boundary');
`);
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
// --- Authenticated clone rehearsal ---------------------------------------
let rehearsal=readFileSync(resolve(out,'rehearse-collection-usage-113-v2.sh'),'utf8');
rehearsal=replace(rehearsal,'hollowgate-api:collection-delete-109','hollowgate-api:collection-usage-113');
rehearsal=rehearsal.replace(/docker exec "\$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "\$CLONE" -c "DO \\\$\\\$[\s\S]*?cat "\$EVIDENCE\/usage-timing\.log"\n/,'');
rehearsal=replace(rehearsal,'066_vtt_visual_asset_usage_batch.sql','067_vtt_user_avatar_recovery.sql');
rehearsal=replace(rehearsal,'collection-migration.log','avatar-migration.log');
rehearsal=replace(rehearsal,'visual-asset-service;do','visual-asset-service session-repository;do');
rehearsal=replace(rehearsal,'docker inspect "$API" | python3 -c',
 `docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c "UPDATE hollowgate_auth.users SET avatar_url='data:image/jpeg;base64,AAAA' WHERE id='a8500000-0000-4000-8000-000000000002'" > "$EVIDENCE/avatar-fixture.log" 2>&1
docker exec -i "$QA" node --input-type=module < "$ROOT/avatar118-http.mjs" > "$EVIDENCE/avatar-http.log" 2>&1
cat "$EVIDENCE/avatar-http.log"
docker inspect "$API" | python3 -c`);
rehearsal=rehearsal.replaceAll('-usage113-$$','-avatar118-$$');
write('rehearse-avatar-recovery-118.sh',rehearsal);
// --- Coordinated release -------------------------------------------------
let release=readFileSync(resolve(out,'release-collection-usage-batch-113-v2.sh'),'utf8');
release=replace(release,'hollowgate-api:collection-delete-109','hollowgate-api:collection-usage-113');
release=replace(release,'== e97e27cf289c89cd35d52ce2bc21f0adf49567cb3d503e57b9b6921d5d5f74bf',
 '== 90c32692fad2d0bfec91176a6652391b112d2818cf6d8acd2418c889987c301d');
release=replace(release,"to_regprocedure('hollowgate_vtt.visual_asset_collection_usage_all(uuid,uuid)') IS NULL",
 `NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='hollowgate_auth' AND table_name='users' AND column_name='avatar_url')`);
release=replace(release,'066_vtt_visual_asset_usage_batch.sql','067_vtt_user_avatar_recovery.sql');
release=replace(release,'migration066.log','migration067.log');
release=replace(release,'SQL066 already installed','avatar column already installed');
release=release.split('visual-asset-service;do').join('visual-asset-service session-repository;do');
release=replace(release,'IMAGE=hollowgate-api:collection-usage-113','IMAGE=hollowgate-api:avatar-recovery-118');
release=replace(release,'BASELINE=hollowgate-api:collection-usage-113-baseline','BASELINE=hollowgate-api:avatar-recovery-118-baseline');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
const prior='.local/hg-campaign-categories-117/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='386a13c4240a27bca5941a200170a14839fae083f5456f8846aea3c88291877d')throw Error('UI117 changed');
write('vtt/index.html',index);
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
 write('vtt/assets/'+name,bytes);
}
release=release.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`)
 .replaceAll('20261208-collection-usage-batch-113-v2','20261208-avatar-recovery-118')
 .replaceAll('hg-collection-usage-batch-113-v2','hg-avatar-recovery-118')
 .replaceAll('/releases/.collection-usage-batch-113-v2.','/releases/.avatar-recovery-118.')
 .replaceAll('release-collection-usage-batch-113-v2.sh','release-avatar-recovery-118.sh')
 .replaceAll('rehearse-collection-usage-113-v2.sh','rehearse-avatar-recovery-118.sh')
 .replaceAll('COLLECTION_USAGE_113_V2','AVATAR_RECOVERY_118');
write('release-avatar-recovery-118.sh',release);
for(const name of ['release-collection-usage-batch-113-v2.sh','rehearse-collection-usage-113-v2.sh',
 '066_vtt_visual_asset_usage_batch.sql','collection109-http.mjs']){
 const i=paths.indexOf(name);
 if(i>=0){paths.splice(i,1);unlinkSync(resolve(out,name));}
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`AVATAR_RECOVERY_118_READY index=${fresh} api=${sha(readFileSync(resolve(out,'api-overlay/src/session-repository.mjs')))}`);
