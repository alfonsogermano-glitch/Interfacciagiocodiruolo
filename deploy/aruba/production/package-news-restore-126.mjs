import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-restore-126');
if(existsSync(out))throw Error('Immutable release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
// Start from the last coordinated release lineage (SQL+API+UI with rollback).
const {cpSync}=await import('node:fs');
cpSync('.local/hg-avatar-surfaces-119',out,{recursive:true});
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync(resolve(dirname(resolve(out,name))),{recursive:true});
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
import {dirname} from 'node:path';
// API modules after 119/121/122: take the real current checkout so the API
// carries every recovered capability already live.
for(const name of ['index','auth-http','campaign-chat-service','campaign-roster-service',
 'session-repository','visual-asset-service','user-avatar-service','news-service'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('071_vtt_news_posts.sql',readFileSync('deploy/aruba/sql/071_vtt_news_posts.sql'));
// Authenticated clone check: news needs a session and returns only safe blocks.
write('news126-http.mjs',`
import assert from 'node:assert/strict';
if(!/^hg_realtime85_\\d+$/.test(process.env.PGDATABASE??''))throw Error('Clone only');
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const cookie='__Host-hg_session='+'B'.repeat(43);
assert.equal((await fetch(root+'/vtt/news')).status,401);
const r=await fetch(root+'/vtt/news',{headers:{cookie}});
assert.equal(r.status,200);
const data=await r.json();
assert.ok(Array.isArray(data.posts));
console.log('NEWS126_CLONE_OK: authenticated read-only news, unauthenticated boundary');
`);
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
let rehearsal=readFileSync(resolve(out,'rehearse-avatar-surfaces-119.sh'),'utf8');
rehearsal=replace(rehearsal,'hollowgate-api:avatar-recovery-118','hollowgate-api:chat-avatar-content-122');
rehearsal=replace(rehearsal,'068_vtt_roster_avatar.sql','071_vtt_news_posts.sql');
rehearsal=replace(rehearsal,'campaign-roster-service;do','campaign-roster-service user-avatar-service news-service;do');
rehearsal=replace(rehearsal,'docker logs "$QA" > "$EVIDENCE/api.log" 2>&1',
 `docker exec -i "$QA" node --input-type=module < "$ROOT/news126-http.mjs" > "$EVIDENCE/news-http.log" 2>&1
cat "$EVIDENCE/news-http.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1`);
rehearsal=rehearsal.replaceAll('-roster119-$$','-news126-$$');
write('rehearse-news-126.sh',rehearsal);
let release=readFileSync(resolve(out,'release-avatar-surfaces-119.sh'),'utf8');
release=replace(release,'hollowgate-api:avatar-recovery-118','hollowgate-api:chat-avatar-content-122');
release=replace(release,'IMAGE=hollowgate-api:avatar-surfaces-119','IMAGE=hollowgate-api:news-restore-126');
release=replace(release,'BASELINE=hollowgate-api:avatar-surfaces-119-baseline','BASELINE=hollowgate-api:news-restore-126-baseline');
release=replace(release,"p.proname='list_owned_campaign_roster' AND pg_get_function_result(p.oid) LIKE '%avatar_url%'",
 "p.proname='list_news_posts'");
release=replace(release,'068_vtt_roster_avatar.sql','071_vtt_news_posts.sql');
release=replace(release,'migration068.log','migration071.log');
release=replace(release,'roster avatar already installed','news already installed');
release=release.split('campaign-roster-service;do').join('campaign-roster-service user-avatar-service news-service;do');
release=replace(release,'rehearse-avatar-surfaces-119.sh','rehearse-news-126.sh');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
const prior='.local/hg-account-actions-125/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='6fb6d038b7f1b6bca4d3d51cd05042cb602ff5e07988455f8aa9f0b342ce6826')throw Error('UI125 changed');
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
 .replaceAll('20261208-avatar-surfaces-119','20261209-news-restore-126')
 .replaceAll('hg-avatar-surfaces-119','hg-news-restore-126')
 .replaceAll('/releases/.avatar-surfaces-119.','/releases/.news-restore-126.')
 .replaceAll('release-avatar-surfaces-119.sh','release-news-126.sh')
 .replaceAll('AVATAR_SURFACES_119','NEWS_RESTORE_126');
write('release-news-126.sh',release);
for(const name of ['release-avatar-surfaces-119.sh','rehearse-avatar-surfaces-119.sh']){
 const i=paths.indexOf(name);if(i>=0){paths.splice(i,1);(await import('node:fs')).unlinkSync(resolve(out,name));}
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`NEWS_RESTORE_126_READY index=${fresh} api=${sha(readFileSync(resolve(out,'api-overlay/src/news-service.mjs')))}`);
