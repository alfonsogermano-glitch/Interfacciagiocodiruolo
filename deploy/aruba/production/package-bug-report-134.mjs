import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-bug-report-134');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-news-restore-126-v4',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync(dirname(resolve(out,name)),{recursive:true});
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
for(const name of ['index','auth-http','bug-report-service'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('072_vtt_bug_reports.sql',readFileSync('deploy/aruba/sql/072_vtt_bug_reports.sql'));
const live={index:'8f05708061bf4c87d2001706eda7fd164e3b0de06a04c38d15599400718d2083',
 'auth-http':'20a7fae2ecf1cd6e2ef4b64a0d0bc24ed73cff8e7a7c28912302a76c72705234',
 'campaign-chat-service':'66e301ab1da0ff44be6fb37352eccacad3435d8d7d538484b82213368f6b70bd',
 'campaign-service':'7f332bb9ce58bfa41a5d2778c6ed4d79151386087993eb7b3a1649510d5e04e3',
 'visual-asset-service':'90c32692fad2d0bfec91176a6652391b112d2818cf6d8acd2418c889987c301d',
 'session-repository':'a6847591d9755ab4e65460ade4373fa5f7ad11b0fca3feedc36eadfb25129c9f',
 'campaign-roster-service':'43ecf1cc32ad52dc84587b926a97a6b12152595962e4664bb0459a48efa1d925',
 'character-claim-service':'f0dc7d58e944a774d1c7f6b40038b8881ca412d13cd54b55a4647e0819aa6576'};
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
// --- rehearsal -----------------------------------------------------------
let rehearsal=readFileSync(resolve(out,'rehearse-news-126-v4.sh'),'utf8');
rehearsal=replace(rehearsal,'hollowgate-api:chat-avatar-content-122','hollowgate-api:news-restore-126');
rehearsal=replace(rehearsal,'071_vtt_news_posts.sql','072_vtt_bug_reports.sql');
let http=readFileSync(resolve(out,'news126-http.mjs'),'utf8');
http=replace(http,"console.log('NEWS126_CLONE_OK",`const origin=process.env.AUTH_ORIGIN;
const bug=await fetch(root+'/vtt/bug-reports',{method:'POST',headers:{cookie,origin,'content-type':'application/json'},
 body:JSON.stringify({message:'QA bug report'})});
assert.equal(bug.status,201);
assert.ok((await bug.json()).id);
assert.equal((await fetch(root+'/vtt/bug-reports')).status,401);
assert.equal((await fetch(root+'/vtt/bug-reports',{method:'POST',headers:{cookie,'content-type':'application/json'},
 body:'{"message":"x"}'})).status,403);
assert.equal((await fetch(root+'/vtt/bug-reports',{headers:{cookie}})).status,200);
console.log('BUG134_CLONE_OK: stored report bound to session, origin required, unauthenticated boundary');
console.log('NEWS126_CLONE_OK`);
write('news126-http.mjs',http);
rehearsal=rehearsal.replaceAll('-news126-$$','-bug134-$$');
write('rehearse-bug-report-134.sh',rehearsal);
// --- release -------------------------------------------------------------
let release=readFileSync(resolve(out,'release-news-126-v4.sh'),'utf8');
release=replace(release,'hollowgate-api:chat-avatar-content-122','hollowgate-api:news-restore-126');
release=replace(release,'IMAGE=hollowgate-api:news-restore-126','IMAGE=hollowgate-api:bug-report-134');
release=replace(release,'BASELINE=hollowgate-api:news-restore-126-baseline','BASELINE=hollowgate-api:bug-report-134-baseline');
release=replace(release,"p.proname='list_news_posts'","p.proname='insert_bug_report'");
release=replace(release,"die 'news already installed'","die 'bug reports already installed'");
release=replace(release,'071_vtt_news_posts.sql','072_vtt_bug_reports.sql');
release=replace(release,'migration071.log','migration072.log');
for(const [name,hash] of Object.entries(live)){
 const re=new RegExp(`(sha256sum /app/src/${name.replaceAll('-','\\-')}\\.mjs \\| cut -d' ' -f1\\) == )[0-9a-f]{64}`);
 if(re.test(release))release=release.replace(re,(_,prefix)=>prefix+hash);
}
release=release.split('campaign-roster-service;do').join('campaign-roster-service bug-report-service;do');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
const prior='.local/hg-hero-avatar-133/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='09d71493f681c9376acf62c9babb5dfdf835a646e9bfdae282744b7bbb9da43f')throw Error('UI133 changed');
write('vtt/index.html',index);
const available=new Set((await import('node:fs')).readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
 write('vtt/assets/'+name,bytes);
}
release=release.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`)
 .replaceAll('20261209-news-restore-126-v4','20261209-bug-report-134')
 .replaceAll('hg-news-restore-126-v4','hg-bug-report-134')
 .replaceAll('/releases/.news-restore-126-v4.','/releases/.bug-report-134.')
 .replaceAll('release-news-126-v4.sh','release-bug-report-134.sh')
 .replaceAll('rehearse-news-126-v4.sh','rehearse-bug-report-134.sh')
 .replaceAll('NEWS_RESTORE_126_V4','BUG_REPORT_134');
write('release-bug-report-134.sh',release);
for(const name of ['release-news-126-v4.sh','rehearse-news-126-v4.sh']){
 const i=paths.indexOf(name);if(i>=0){paths.splice(i,1);unlinkSync(resolve(out,name));}
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`BUG_REPORT_134_READY index=${fresh}`);
