import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-branding-source-rehearsal-108-v2');
if(existsSync(out))throw Error('Immutable bundle exists');
cpSync('.local/hg-portrait-presence-103',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{
 writeFileSync(resolve(out,name),bytes);
 if(!paths.includes(name))paths.push(name);
};
for(const name of ['auth-http','campaign-service'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('064_vtt_campaign_branding_sources.sql',readFileSync('deploy/aruba/sql/064_vtt_campaign_branding_sources.sql'));
write('branding108-http.mjs',`
import assert from 'node:assert/strict';
if(!/^hg_realtime85_\\d+$/.test(process.env.PGDATABASE??''))throw Error('Clone only');
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const campaign='a8500000-0000-4000-8000-000000000003';
async function call(actor,path,method='GET',body){
 const r=await fetch(root+path,{method,headers:{cookie:'__Host-hg_session='+(actor==='gm'?'A':'B').repeat(43),
 ...(method==='GET'?{}:{origin:process.env.AUTH_ORIGIN,'content-type':'application/json'})},
 ...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,body:await r.json()};
}
const path='/vtt/campaigns/'+campaign+'/branding-source/cover';
assert.equal((await call('gm',path)).status,200);
const assets=await call('gm','/vtt/campaigns/'+campaign+'/visual-assets');
assert.equal(assets.status,200);
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const ids=[];
for(const label of ['original','crop']){
 const id=crypto.randomUUID();ids.push(id);
 const r=await call('gm','/vtt/campaigns/'+campaign+'/visual-assets','PUT',{
 id,campaignId:campaign,name:label,type:'other',imageDataUrl:image,thumbnailDataUrl:image});
 assert.equal(r.status,200);
}
const data={sourceAssetId:ids[0],cropAssetId:ids[1],cropArea:{x:0,y:0,width:100,height:100}};
assert.equal((await call('player',path,'PUT',data)).status,404);
assert.equal((await call('gm',path,'PUT',data)).status,200);
const read=await call('gm',path);
assert.equal(read.body.source.sourceAssetId,ids[0]);
assert.equal(read.body.source.cropAssetId,ids[1]);
assert.deepEqual(read.body.source.cropArea,data.cropArea);
assert.ok(read.body.cropAssetIds.includes(ids[1]));
assert.equal((await call('player',path)).body.source,null);
console.log('BRANDING108_CLONE_OK: original and crop separate, restored crop, hidden technical IDs, player write denied');
`);
let script=readFileSync(resolve(out,'rehearse-portrait-presence-103.sh'),'utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('== hollowgate-api:console-noise-102','== hollowgate-api:portrait-presence-103');
replace('== 829acb8edd2d9655032ba094a4fa19025b0d45b30649d1335eae2746fe96d3a7',
 '== f0dc7d58e944a774d1c7f6b40038b8881ca412d13cd54b55a4647e0819aa6576');
replace('-portrait103-$$','-branding108-$$');
replace('logical-character-catalog-service character-claim-service;do',
 'logical-character-catalog-service character-claim-service campaign-service;do');
replace('docker inspect "$API" | python3 -c',`docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" < "$ROOT/064_vtt_campaign_branding_sources.sql" > "$EVIDENCE/branding-migration.log" 2>&1
docker inspect "$API" | python3 -c`);
replace('docker logs "$QA" > "$EVIDENCE/api.log" 2>&1',`docker exec -i "$QA" node --input-type=module < "$ROOT/branding108-http.mjs" > "$EVIDENCE/branding-http.log" 2>&1
cat "$EVIDENCE/branding-http.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1`);
write('rehearse-branding-source-108.sh',script);
for(const name of ['release-portrait-presence-103.sh','rehearse-portrait-presence-103.sh']){
 unlinkSync(resolve(out,name));paths.splice(paths.indexOf(name),1);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('BRANDING108_REHEARSAL_READY');
