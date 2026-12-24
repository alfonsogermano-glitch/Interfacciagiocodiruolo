import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync,unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-usage-batch-113');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-collection-delete-release-109-v4',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 mkdirSync(dirname(resolve(out,name)),{recursive:true});
 writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);
};
const liveAssetService='e97e27cf289c89cd35d52ce2bc21f0adf49567cb3d503e57b9b6921d5d5f74bf';
write('api-overlay/src/visual-asset-service.mjs',readFileSync('apps/aruba-api/src/visual-asset-service.mjs'));
write('066_vtt_visual_asset_usage_batch.sql',readFileSync('deploy/aruba/sql/066_vtt_visual_asset_usage_batch.sql'));
const prior='.local/hg-collection-polish-112/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='a27e6f3f6285904cb5361b9ec1975667d45c8f28ac96df13ca67b3959a3e04f8')throw Error('UI112 changed');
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
let release=readFileSync(resolve(out,'release-collection-delete-109-v4.sh'),'utf8');
let rehearsal=readFileSync(resolve(out,'rehearse-collection-delete-109.sh'),'utf8');
const replace=(text,a,b)=>{if(!text.includes(a))throw Error('Contract changed: '+a);return text.replace(a,()=>b);};
// Release: same API/frontend cutover shape, new SQL and baselines.
release=replace(release,'hollowgate-api:branding-source-108','hollowgate-api:collection-delete-109');
release=replace(release,'== b1d703cc9916df8d189fcb40359c3b93aef0439a7377550a8b1cf050b4cd02d3',`== ${liveAssetService}`);
release=replace(release,"to_regprocedure('hollowgate_vtt.delete_collection_visual_asset(uuid,uuid,uuid,text)') IS NULL","to_regprocedure('hollowgate_vtt.visual_asset_collection_usage_all(uuid,uuid)') IS NULL");
release=replace(release,'065_vtt_visual_asset_collection_delete.sql','066_vtt_visual_asset_usage_batch.sql');
release=replace(release,'rehearse-collection-delete-109.sh','rehearse-collection-usage-113.sh');
release=replace(release,'IMAGE=hollowgate-api:collection-delete-109','IMAGE=hollowgate-api:collection-usage-113');
release=replace(release,'BASELINE=hollowgate-api:collection-delete-109-baseline','BASELINE=hollowgate-api:collection-usage-113-baseline');
release=replace(release,'migration065.log','migration066.log');
release=replace(release,"SQL064 already installed","SQL066 already installed");
release=release.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`)
 .replaceAll('20261208-collection-delete-109-v4','20261208-collection-usage-batch-113')
 .replaceAll('hg-collection-delete-109-v4','hg-collection-usage-batch-113')
 .replaceAll('/releases/.collection-delete-109-v4.','/releases/.collection-usage-batch-113.')
 .replaceAll('release-collection-delete-109-v4.sh','release-collection-usage-batch-113.sh')
 .replaceAll('COLLECTION109_V4','COLLECTION_USAGE_113');
// Rehearsal: clone already contains SQL065, so only 066 is applied, then the
// old and new usage scans are timed on the real campaign data.
rehearsal=replace(rehearsal,'hollowgate-api:branding-source-108','hollowgate-api:collection-delete-109');
rehearsal=replace(rehearsal,'065_vtt_visual_asset_collection_delete.sql','066_vtt_visual_asset_usage_batch.sql');
rehearsal=replace(rehearsal,'docker inspect "$API" | python3 -c',`docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c "DO \\$\\$
DECLARE t timestamptz; old_ms numeric; new_ms numeric;
BEGIN
 t:=clock_timestamp();
 PERFORM hollowgate_vtt.visual_asset_collection_usage('3c298159-e7d1-4507-ad06-b44765968162','b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b',a.id)
  FROM hollowgate_vtt.visual_assets a WHERE a.campaign_id='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
 old_ms:=extract(milliseconds FROM clock_timestamp()-t);
 t:=clock_timestamp();
 PERFORM hollowgate_vtt.visual_asset_collection_usage_all('3c298159-e7d1-4507-ad06-b44765968162','b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b');
 new_ms:=extract(milliseconds FROM clock_timestamp()-t);
 RAISE NOTICE 'USAGE_TIMING old_ms=% new_ms=%',round(old_ms),round(new_ms);
END \\$\\$;" > "$EVIDENCE/usage-timing.log" 2>&1
cat "$EVIDENCE/usage-timing.log"
docker inspect "$API" | python3 -c`);
rehearsal=rehearsal.replaceAll('-collection109-$$','-usage113-$$');
write('rehearse-collection-usage-113.sh',rehearsal);
write('release-collection-usage-batch-113.sh',release);
for(const name of ['release-collection-delete-109-v4.sh','rehearse-collection-delete-109.sh']){
 unlinkSync(resolve(out,name));paths.splice(paths.indexOf(name),1);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`COLLECTION_USAGE_113_READY index=${fresh} api=${sha(readFileSync(resolve(out,'api-overlay/src/visual-asset-service.mjs')))}`);
