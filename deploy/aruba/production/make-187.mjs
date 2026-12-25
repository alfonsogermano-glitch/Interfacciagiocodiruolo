import {readFileSync,writeFileSync} from 'node:fs';
const src='deploy/aruba/production/release-parity-186.sh';
const dst='deploy/aruba/production/release-parity-187.sh';
let s=readFileSync(src,'utf8');
s=s.replace('# Production parity release 186: GM PNG/Monster folders, narrative copy/unassign/delete,\n# entity folder/search SQL 087, API overlay and VTT bundle.',
 '# Production parity release 187: central narrative managers parity, validated\n# environment placement SQL 088, locations endpoint and VTT bundle.');
s=s.replaceAll('20261224-parity-186','20261224-parity-187');
s=s.replaceAll('hg-parity-186','hg-parity-187');
s=s.replaceAll('.parity-186.','.parity-187.');
s=s.replaceAll('hg_parity_186_','hg_parity_187_');
s=s.replaceAll('hollowgate-api:parity-186','hollowgate-api:parity-187');
s=s.replaceAll('PARITY_186','PARITY_187');
s=s.replace('BASELINE_API_TAG=hollowgate-api:parity-185b','BASELINE_API_TAG=hollowgate-api:parity-186');
s=s.replace('OLD_INDEX=45927296d5e4e70bc1f0310482dbab14dd7c6157dc6b8b7d1c41b1d5d4136412',
 'OLD_INDEX=4a5509ffc4ff37f26a7892dc5897a09a6205d2a3c998d9cd187d68d20f6b7739');
s=s.replace('NEW_INDEX=4a5509ffc4ff37f26a7892dc5897a09a6205d2a3c998d9cd187d68d20f6b7739',
 'NEW_INDEX=dd40c5b875c32a7641acfd36fa55f437c60386ea7ed8f7b218908337e9dd81e4');
s=s.replace(/SQL_FILES=\(\n[\s\S]*?\n\)/, 'SQL_FILES=(\n 088_vtt_narrative_environment_placement.sql\n)');
s=s.replace(/ for t in parity-186\.test\.mjs parity-185\.test\.mjs \\\n  narrative-content-service\.test\.mjs narrative-content-contract\.test\.mjs narrative-content-http\.test\.mjs \\\n  campaign-chat-service\.test\.mjs campaign-notes-http\.test\.mjs campaign-notes-service\.test\.mjs \\\n  auth-http\.test\.mjs chapter-http-contract\.test\.mjs campaign-folders-http\.test\.mjs; do/,
 ` for t in parity-187.test.mjs parity-186.test.mjs parity-185.test.mjs \\
  narrative-content-service.test.mjs narrative-content-contract.test.mjs narrative-content-http.test.mjs \\
  campaign-chat-service.test.mjs campaign-notes-http.test.mjs campaign-notes-service.test.mjs \\
  auth-http.test.mjs chapter-http-contract.test.mjs campaign-folders-http.test.mjs; do`);
const between=(text,startMarker,endMarker,replacement)=>{
 const start=text.indexOf(startMarker);
 const end=text.indexOf(endMarker,start);
 if(start<0||end<0)throw Error('marker not found: '+startMarker);
 return text.slice(0,start)+replacement+text.slice(end);
};
const oldLocationsAnchor=` s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaign-entity-folders?campaignId=00000000-0000-4000-8000-000000000001&entityType=npc').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label entity folders status=$s" >&2; return 1; }`;
if(!s.includes(oldLocationsAnchor))throw Error('check_protected anchor missing');
s=s.replace(oldLocationsAnchor,oldLocationsAnchor+`
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/locations').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label narrative locations status=$s" >&2; return 1; }`);
s=s.replace('protected endpoints: ice=401 map=401 entity-folders=401 narrative-folder=401 unassign=401 styles=401 purge=401 bootstrap=401',
 'protected endpoints: ice=401 map=401 entity-folders=401 locations=401 narrative-folder=401 unassign=401 styles=401 purge=401 bootstrap=401');
s=between(s,'sql_preconditions(){','apply_migrations(){',`sql_preconditions(){
 local out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
SELECT
 (to_regclass('hollowgate_vtt.locations') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.list_owned_locations(uuid,uuid)') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.save_owned_narrative_content(uuid,uuid,text,uuid,jsonb)') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.assign_owned_narrative_folder(uuid,uuid,text,uuid,uuid)') IS NOT NULL),
 (to_regprocedure('hollowgate_vtt.narrative_content_owner_authorized(uuid,uuid)') IS NOT NULL),
 pg_has_role('hollowgate_auth_app','hollowgate_api_runtime','MEMBER');") || return 1
 [[ $out == 't|t|t|t|t|t' ]]
}
verify_schema(){
 local db=$1 out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$db" -c "
SELECT
 (to_regprocedure('hollowgate_vtt.list_owned_locations(uuid,uuid)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.list_owned_locations(uuid,uuid)','EXECUTE'),
 (to_regprocedure('hollowgate_vtt.save_owned_narrative_content(uuid,uuid,text,uuid,jsonb)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_narrative_content(uuid,uuid,text,uuid,jsonb)','EXECUTE'),
 (position('v_environment' in pg_get_functiondef('hollowgate_vtt.save_owned_narrative_content(uuid,uuid,text,uuid,jsonb)'::regprocedure))>0),
 (position('folderId' in pg_get_functiondef('hollowgate_vtt.save_owned_narrative_content(uuid,uuid,text,uuid,jsonb)'::regprocedure))>0);") || return 1
 [[ $out == 't|t|t|t|t|t' ]]
}
`);
const probeAnchor=` status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \\
  "\$BASE/vtt/campaign-entity-folders?campaignId=00000000-0000-4000-8000-000000000001&entityType=npc") ||
  die 'public entity folders probe failed'
 [[ \$status == 401 ]] || die "public entity folders status differs: \$status"`;
if(!s.includes(probeAnchor))throw Error('public probe anchor missing');
s=s.replace(probeAnchor,probeAnchor+`
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \\
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/locations") ||
  die 'public narrative locations probe failed'
 [[ $status == 401 ]] || die "public narrative locations status differs: $status"`);
const leftovers=s.split('\n').filter(line=>/186b|186B|parity-186\b/.test(line)&&
 !line.includes('BASELINE_API_TAG=hollowgate-api:parity-186')&&
 !line.includes('parity-186.test.mjs'));
if(leftovers.length)throw Error('leftover 186 reference: '+leftovers[0]);
writeFileSync(dst,s);
console.log('wrote',dst);
