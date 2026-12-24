import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-collection-delete-rehearsal-109');
if(existsSync(out))throw Error('Immutable bundle exists');
cpSync('.local/hg-branding-source-release-108',out,{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(x=>x.slice(66));
const write=(name,bytes)=>{writeFileSync(resolve(out,name),bytes);if(!paths.includes(name))paths.push(name);};
for(const name of ['auth-http','visual-asset-service'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
write('065_vtt_visual_asset_collection_delete.sql',readFileSync('deploy/aruba/sql/065_vtt_visual_asset_collection_delete.sql'));
write('collection109-http.mjs',`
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
const path='/vtt/campaigns/'+campaign+'/visual-asset-collection';
assert.equal((await call('player',path)).status,404);
const items=(await call('gm',path)).body.items;
const source=items.find(i=>i.name==='original');
assert.ok(source);assert.ok(source.usage.includes('Sorgente copertina campagna'));
assert.equal((await call('player',path+'/'+source.id,'DELETE',{confirmation:source.confirmation})).status,404);
assert.equal((await call('gm',path+'/'+source.id,'DELETE',{confirmation:'0'.repeat(32)})).status,409);
assert.equal((await call('gm',path+'/'+source.id,'DELETE',{confirmation:source.confirmation})).status,200);
assert.ok(!(await call('gm',path)).body.items.some(i=>i.id===source.id));
const campaigns=await call('gm','/vtt/campaigns');
assert.equal(campaigns.body.campaigns.find(c=>c.id===campaign).coverImageUrl,null);
console.log('COLLECTION109_CLONE_OK: usage indicator, owner-only deletion, stale confirmation rejected, source deleted and cover cleared');
`);
let script=readFileSync(resolve(out,'rehearse-branding-source-108.sh'),'utf8');
const replace=(a,b)=>{if(!script.includes(a))throw Error('Contract changed: '+a);script=script.replace(a,()=>b);};
replace('== hollowgate-api:portrait-presence-103','== hollowgate-api:branding-source-108');
replace('== adf62eb22f66845693a2aabc33c1af18b9a741465584843c138cb330d16b96b8',
 '== '+sha(readFileSync('.local/hg-branding-source-release-108/api-overlay/src/auth-http.mjs')));
replace('-branding108-$$','-collection109-$$');
replace('logical-character-catalog-service character-claim-service campaign-service;do',
 'logical-character-catalog-service character-claim-service campaign-service visual-asset-service;do');
replace('064_vtt_campaign_branding_sources.sql" > "$EVIDENCE/branding-migration.log"',
 '065_vtt_visual_asset_collection_delete.sql" > "$EVIDENCE/collection-migration.log"');
replace('docker logs "$QA" > "$EVIDENCE/api.log" 2>&1',`docker exec -i "$QA" node --input-type=module < "$ROOT/collection109-http.mjs" > "$EVIDENCE/collection-http.log" 2>&1
cat "$EVIDENCE/collection-http.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1`);
write('rehearse-collection-delete-109.sh',script);
for(const name of ['release-branding-source-108.sh','rehearse-branding-source-108.sh']){
 unlinkSync(resolve(out,name));paths.splice(paths.indexOf(name),1);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('COLLECTION109_REHEARSAL_READY');
