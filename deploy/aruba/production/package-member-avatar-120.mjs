import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-member-avatar-120');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-avatar-surfaces-119/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='112444a2f0f382ed11549685aa449849813826eddeff889a88b9f2842a9de678')
 throw Error('UI119 baseline changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-campaign-categories-117/release-campaign-categories-117.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('hollowgate-api:collection-usage-113','hollowgate-api:avatar-surfaces-119');
replace('API baseline differs from 113','API baseline differs from 119');
script=script.replaceAll('20261208-campaign-categories-117','20261208-member-avatar-120')
 .replaceAll('hg-campaign-categories-117','hg-member-avatar-120')
 .replaceAll('.campaign-categories-117.','.member-avatar-120.')
 .replaceAll('release-campaign-categories-117.sh','release-member-avatar-120.sh')
 .replaceAll('CAMPAIGN_CATEGORIES_117','MEMBER_AVATAR_120');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-member-avatar-120.sh" "$@"'))throw Error('Canonical launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-member-avatar-120.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-member-avatar-120.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
}
for(const name of [...seen].sort()){
 const bytes=readFileSync(build+'/assets/'+name);
 if(existsSync(prior+'/assets/'+name)){
  if(sha(bytes)!==sha(readFileSync(prior+'/assets/'+name)))throw Error('Asset collision: '+name);
  continue;
 }
 writeFileSync(resolve(out,'vtt/assets',name),bytes);paths.push('vtt/assets/'+name);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`MEMBER_AVATAR_120_READY index=${fresh} newAssets=${paths.length-2}`);
