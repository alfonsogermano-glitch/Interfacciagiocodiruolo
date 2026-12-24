import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-branding-source-release-108');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-branding-source-rehearsal-108-v2',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync(dirname(resolve(out,name)),{recursive:true});
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
for(const name of ['auth-http','campaign-service']){
 if(sha(readFileSync(`apps/aruba-api/src/${name}.mjs`))!==sha(readFileSync(resolve(out,`api-overlay/src/${name}.mjs`))))
  throw Error('Candidate differs from passed clone: '+name);
}
const old=sha(readFileSync('.local/hg-branding-diagnostics-107/vtt/index.html'));
if(old!=='60092a8f5396f81ff571fd6b96b335f192ba475e8af2023da3700ac4f73aaa22')throw Error('UI107 changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
write('vtt/index.html',index);
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
 write('vtt/assets/'+name,bytes);
}
if(seen.size<2)throw Error('Asset closure empty');
let script=readFileSync('.local/hg-portrait-presence-103/release-portrait-presence-103.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('== hollowgate-api:console-noise-102','== hollowgate-api:portrait-presence-103');
replace('== 829acb8edd2d9655032ba094a4fa19025b0d45b30649d1335eae2746fe96d3a7',
 '== f0dc7d58e944a774d1c7f6b40038b8881ca412d13cd54b55a4647e0819aa6576');
replace('IMAGE=hollowgate-api:portrait-presence-103','IMAGE=hollowgate-api:branding-source-108');
replace('BASELINE=hollowgate-api:portrait-presence-103-baseline','BASELINE=hollowgate-api:branding-source-108-baseline');
script=script.replaceAll('PORTRAIT103','BRANDING108').replaceAll('.portrait103','.branding108')
 .replaceAll('20261207-portrait-presence-103','20261208-branding-source-108')
 .replaceAll('hg-portrait-presence-103','hg-branding-source-108')
 .replaceAll('/releases/.portrait-presence-103.','/releases/.branding-source-108.')
 .replaceAll('release-portrait-presence-103.sh','release-branding-source-108.sh')
 .replaceAll('rehearse-portrait-presence-103.sh','rehearse-branding-source-108.sh');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
replace('ready || die \'API not ready\'',`[[ $(docker exec "$API" sha256sum /app/src/campaign-service.mjs | cut -d' ' -f1) == ce790632743f43333f461de9c50f99598eef366152dd79e0049a9ed405780d5b ]] || die 'Campaign service baseline changed'
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c "SELECT to_regclass('hollowgate_vtt.campaign_branding_sources') IS NULL" | grep -x t) == t ]] || die 'SQL064 already installed'
ready || die 'API not ready'`);
replace('logical-character-catalog-service character-claim-service;do',
 'logical-character-catalog-service character-claim-service campaign-service;do');
replace('api_changed=1\n',`docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$ROOT/064_vtt_campaign_branding_sources.sql" > "$BACKUP/migration064.log" 2>&1
api_changed=1
`);
script=script.replaceAll('previous API/UI; no SQL changes','previous API/UI; additive SQL064 retained')
 .replaceAll('Live two-session acceptance required: simultaneous 3D starts, delayed results, hidden-tab resume and reconnect.',
 'Live branding acceptance required: reopen original, restore crop, collection without new technical crops. Existing duplicates retained.');
if(!script.includes('exec bash "$CANONICAL/release-branding-source-108.sh" "$@"'))throw Error('Canonical launcher mismatch');
write('release-branding-source-108.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`BRANDING108_RELEASE_READY index=${fresh} manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
