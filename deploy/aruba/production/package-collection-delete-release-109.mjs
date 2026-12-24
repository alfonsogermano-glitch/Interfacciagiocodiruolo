import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-delete-release-109');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-branding-source-release-108',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync(dirname(resolve(out,name)),{recursive:true});
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
for(const name of ['auth-http','visual-asset-service'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('065_vtt_visual_asset_collection_delete.sql',readFileSync('deploy/aruba/sql/065_vtt_visual_asset_collection_delete.sql'));
const previous='.local/hg-branding-source-release-108/vtt';
const old=sha(readFileSync(previous+'/index.html'));
if(old!=='4be25306e9519405e2d572944e3070ff1e5115ec1306b3cff871e6521fe1269a')throw Error('UI108 changed');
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
let script=readFileSync('.local/hg-branding-source-release-108/release-branding-source-108.sh','utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('== hollowgate-api:portrait-presence-103','== hollowgate-api:branding-source-108');
replace('IMAGE=hollowgate-api:branding-source-108','IMAGE=hollowgate-api:collection-delete-109');
replace('BASELINE=hollowgate-api:branding-source-108-baseline','BASELINE=hollowgate-api:collection-delete-109-baseline');
replace('== f0dc7d58e944a774d1c7f6b40038b8881ca412d13cd54b55a4647e0819aa6576',
 '== 80c01aa8c5733fbad1f0fd4adb0cc15c919a585960ce522c65728e6885870163');
replace('campaign-service;do','campaign-service visual-asset-service;do');
replace("to_regclass('hollowgate_vtt.campaign_branding_sources') IS NULL","to_regprocedure('hollowgate_vtt.delete_collection_visual_asset(uuid,uuid,uuid,text)') IS NULL");
replace('064_vtt_campaign_branding_sources.sql','065_vtt_visual_asset_collection_delete.sql');
replace('migration064.log','migration065.log');
replace('additive SQL064 retained','additive SQL065 retained');
script=script.replaceAll('BRANDING108','COLLECTION109').replaceAll('.branding108','.collection109')
 .replaceAll('20261208-branding-source-108','20261208-collection-delete-109')
 .replaceAll('hg-branding-source-108','hg-collection-delete-109')
 .replaceAll('/releases/.branding-source-108.','/releases/.collection-delete-109.')
 .replaceAll('release-branding-source-108.sh','release-collection-delete-109.sh')
 .replaceAll('rehearse-branding-source-108.sh','rehearse-collection-delete-109.sh');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
replace("ready || die 'API not ready'",`[[ $(docker exec "$API" sha256sum /app/src/visual-asset-service.mjs | cut -d' ' -f1) == b1d703cc9916df8d189fcb40359c3b93aef0439a7377550a8b1cf050b4cd02d3 ]] || die 'Visual asset service baseline changed'
ready || die 'API not ready'`);
if(!script.includes('exec bash "$CANONICAL/release-collection-delete-109.sh" "$@"'))throw Error('Canonical launcher mismatch');
write('release-collection-delete-109.sh',script);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`COLLECTION109_RELEASE_READY index=${fresh} manifest=${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
