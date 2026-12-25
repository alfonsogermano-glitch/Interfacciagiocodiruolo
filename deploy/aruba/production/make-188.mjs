import {readFileSync,writeFileSync} from 'node:fs';
const src='deploy/aruba/production/release-parity-187.sh';
const dst='deploy/aruba/production/release-parity-188.sh';
let s=readFileSync(src,'utf8');
s=s.replace('# Production parity release 187: central narrative managers parity, validated\n# environment placement SQL 088, locations endpoint and VTT bundle.',
 '# Production parity release 188: native catalog media parity, notes-order persistence,\n# legacy note duplication, SQL 089 and VTT bundle.');
s=s.replaceAll('20261224-parity-187','20261224-parity-188');
s=s.replaceAll('hg-parity-187','hg-parity-188');
s=s.replaceAll('.parity-187.','.parity-188.');
s=s.replaceAll('hg_parity_187_','hg_parity_188_');
s=s.replaceAll('hollowgate-api:parity-187','hollowgate-api:parity-188');
s=s.replaceAll('PARITY_187','PARITY_188');
s=s.replace('BASELINE_API_TAG=hollowgate-api:parity-186','BASELINE_API_TAG=hollowgate-api:parity-187');
s=s.replace('OLD_INDEX=4a5509ffc4ff37f26a7892dc5897a09a6205d2a3c998d9cd187d68d20f6b7739',
 'OLD_INDEX=dd40c5b875c32a7641acfd36fa55f437c60386ea7ed8f7b218908337e9dd81e4');
s=s.replace('NEW_INDEX=dd40c5b875c32a7641acfd36fa55f437c60386ea7ed8f7b218908337e9dd81e4',
 'NEW_INDEX=e804333a7f14e6e1a72314879483bbedd7d04ffc32b69c0b6563cc4a6100b1bc');
s=s.replace(/SQL_FILES=\(\n[\s\S]*?\n\)/, 'SQL_FILES=(\n 089_vtt_catalog_media_delete_and_notes_order.sql\n)');
s=s.replace(/ for t in parity-187\.test\.mjs parity-186\.test\.mjs parity-185\.test\.mjs \\\n  narrative-content-service\.test\.mjs narrative-content-contract\.test\.mjs narrative-content-http\.test\.mjs \\\n  campaign-chat-service\.test\.mjs campaign-notes-http\.test\.mjs campaign-notes-service\.test\.mjs \\\n  auth-http\.test\.mjs chapter-http-contract\.test\.mjs campaign-folders-http\.test\.mjs; do/,
 ` for t in parity-188.test.mjs parity-187.test.mjs parity-186.test.mjs parity-185.test.mjs \\
  narrative-content-service.test.mjs narrative-content-contract.test.mjs narrative-content-http.test.mjs \\
  campaign-chat-service.test.mjs campaign-notes-http.test.mjs campaign-notes-service.test.mjs \\
  auth-http.test.mjs chapter-http-contract.test.mjs campaign-folders-http.test.mjs; do`);
const between=(text,startMarker,endMarker,replacement)=>{
 const start=text.indexOf(startMarker);
 const end=text.indexOf(endMarker,start);
 if(start<0||end<0)throw Error('marker not found: '+startMarker);
 return text.slice(0,start)+replacement+text.slice(end);
};
const protectedAnchor=` s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/locations').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label narrative locations status=$s" >&2; return 1; }`;
if(!s.includes(protectedAnchor))throw Error('protected anchor missing');
s=s.replace(protectedAnchor,protectedAnchor+`
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/catalog/native/npcs/00000000-0000-4000-8000-000000000002/media/portrait',{method:'DELETE',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{\\"revision\\":1}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label catalog media delete status=$s" >&2; return 1; }`);
s=s.replace('protected endpoints: ice=401 map=401 entity-folders=401 locations=401 narrative-folder=401 unassign=401 styles=401 purge=401 bootstrap=401',
 'protected endpoints: ice=401 map=401 entity-folders=401 locations=401 narrative-folder=401 unassign=401 catalog-media=401 styles=401 purge=401 bootstrap=401');
s=between(s,'sql_preconditions(){','apply_migrations(){',`sql_preconditions(){
 local out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
SELECT
 (to_regprocedure('hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)') IS NULL),
 (to_regprocedure('hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.assign_native_catalog_entry(uuid,text,uuid,integer,uuid)') IS NOT NULL),
 (to_regclass('hollowgate_vtt.campaign_documents') IS NOT NULL),
 (to_regclass('hollowgate_vtt.catalog_entity_media') IS NOT NULL),
 pg_has_role('hollowgate_auth_app','hollowgate_api_runtime','MEMBER');") || return 1
 [[ $out == 't|t|t|t|t|t' ]]
}
verify_schema(){
 local db=$1 out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$db" -c "
SELECT
 (to_regprocedure('hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)','EXECUTE'),
 (position('notes-order' in pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname='campaign_documents_document_key_check' LIMIT 1)))>0),
 (position('notes-order' in pg_get_functiondef('hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)'::regprocedure))>0),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)','EXECUTE');") || return 1
 [[ $out == 't|t|t|t|t' ]]
}
`);
const probeAnchor=` status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \\
  "\$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/locations") ||
  die 'public narrative locations probe failed'
 [[ \$status == 401 ]] || die "public narrative locations status differs: \$status"`;
if(!s.includes(probeAnchor))throw Error('public probe anchor missing');
s=s.replace(probeAnchor,probeAnchor+`
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X DELETE \\
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \\
  --data '{"revision":1}' \\
  "$BASE/vtt/catalog/native/npcs/00000000-0000-4000-8000-000000000002/media/portrait") ||
  die 'public catalog media delete probe failed'
 [[ $status == 401 ]] || die "public catalog media delete status differs: $status"`);
const leftovers=s.split('\n').filter(line=>/187b|187B|parity-187\b/.test(line)&&
 !line.includes('BASELINE_API_TAG=hollowgate-api:parity-187')&&
 !line.includes('parity-187.test.mjs'));
if(leftovers.length)throw Error('leftover 187 reference: '+leftovers[0]);
writeFileSync(dst,s);
console.log('wrote',dst);
