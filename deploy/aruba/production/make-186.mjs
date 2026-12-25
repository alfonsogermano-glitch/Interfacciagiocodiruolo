import {readFileSync,writeFileSync} from 'node:fs';
const src='deploy/aruba/production/release-parity-185.sh';
const dst='deploy/aruba/production/release-parity-186.sh';
let s=readFileSync(src,'utf8');
s=s.replace('# Production parity release 185: private-chat avatars, per-item Note trash purge,\n# server-persisted dice standard styles, additive SQL and VTT bundle.',
 '# Production parity release 186: GM PNG/Monster folders, narrative copy/unassign/delete,\n# entity folder/search SQL 087, API overlay and VTT bundle.');
s=s.replaceAll('20261224-parity-185b','20261224-parity-186');
s=s.replaceAll('hg-parity-185b','hg-parity-186');
s=s.replaceAll('.parity-185b.','.parity-186.');
s=s.replaceAll('hg_parity_185b_','hg_parity_186_');
s=s.replaceAll('hollowgate-api:parity-185b','hollowgate-api:parity-186');
s=s.replaceAll('PARITY_185B','PARITY_186');
s=s.replace('BASELINE_API_TAG=hollowgate-api:session-parity-175','BASELINE_API_TAG=hollowgate-api:parity-185b');
s=s.replace('OLD_INDEX=b2bdfd2755ea04d651808ad3b8b2611ef948d19a5ad150f8958adf6a538fcbef',
 'OLD_INDEX=45927296d5e4e70bc1f0310482dbab14dd7c6157dc6b8b7d1c41b1d5d4136412');
s=s.replace('NEW_INDEX=45927296d5e4e70bc1f0310482dbab14dd7c6157dc6b8b7d1c41b1d5d4136412',
 'NEW_INDEX=4a5509ffc4ff37f26a7892dc5897a09a6205d2a3c998d9cd187d68d20f6b7739');
s=s.replace(/SQL_FILES=\(\n[\s\S]*?\n\)/, 'SQL_FILES=(\n 087_vtt_narrative_folders_and_actions.sql\n)');

const between=(text,startMarker,endMarker,replacement)=>{
 const start=text.indexOf(startMarker);
 const end=text.indexOf(endMarker,start);
 if(start<0||end<0)throw Error('marker not found: '+startMarker);
 return text.slice(0,start)+replacement+text.slice(end);
};
s=between(s,'check_protected(){','sql_preconditions(){',`check_protected(){
 local c=$1 label=$2 s
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/ice-credentials',{method:'POST',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label ice-credentials status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/chapter-maps/00000000-0000-4000-8000-000000000002/content').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label chapter-map status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaign-entity-folders?campaignId=00000000-0000-4000-8000-000000000001&entityType=npc').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label entity folders status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/narrative/npcs/00000000-0000-4000-8000-000000000002/folder',{method:'PATCH',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{\\"folderId\\":null}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label narrative folder status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/narrative/npcs/00000000-0000-4000-8000-000000000002/unassign',{method:'POST',headers:{origin:'https://www.hollowgate.quest'}}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label narrative unassign status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/dice-standard-styles').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label dice styles status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/campaign-notes/trash/purge',{method:'POST',headers:{origin:'https://www.hollowgate.quest','content-type':'application/json'},body:'{}'}).then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label note purge status=$s" >&2; return 1; }
 s=$(docker exec "$c" node -e \\
  "fetch('http://127.0.0.1:3000/vtt/bootstrap').then(r=>console.log(r.status)).catch(()=>console.log('ERR'))") || return 1
 [[ $s == 401 ]] || { echo "$label bootstrap status=$s" >&2; return 1; }
 echo "$label protected endpoints: ice=401 map=401 entity-folders=401 narrative-folder=401 unassign=401 styles=401 purge=401 bootstrap=401"
}
`);
s=between(s,'sql_preconditions(){','apply_migrations(){',`sql_preconditions(){
 local out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
SELECT
 (to_regclass('hollowgate_vtt.campaign_entity_folders') IS NULL),
 (to_regclass('hollowgate_vtt.narrative_content_folder_links') IS NULL),
 (to_regprocedure('hollowgate_vtt.list_owned_entity_folders(uuid,uuid,text)') IS NULL),
 (to_regprocedure('hollowgate_vtt.delete_owned_entity_folder(uuid,uuid,uuid,boolean)') IS NULL),
 (to_regprocedure('hollowgate_vtt.copy_owned_narrative_content(uuid,uuid,text,uuid,uuid,uuid)') IS NULL),
 (to_regprocedure('hollowgate_vtt.unassign_owned_narrative_content(uuid,uuid,text,uuid)') IS NULL),
 (to_regclass('hollowgate_vtt.narrative_content_documents') IS NOT NULL),
 (to_regclass('hollowgate_vtt.narrative_entity_notes') IS NOT NULL),
 (to_regclass('hollowgate_vtt.visual_assets') IS NOT NULL),
 (to_regclass('hollowgate_vtt.catalog_entities') IS NOT NULL),
 (to_regclass('hollowgate_vtt.catalog_entity_media') IS NOT NULL),
 (to_regclass('hollowgate_vtt.catalog_entity_notes') IS NOT NULL),
 pg_has_role('hollowgate_auth_app','hollowgate_api_runtime','MEMBER');") || return 1
 [[ $out == 't|t|t|t|t|t|t|t|t|t|t|t|t' ]]
}
verify_schema(){
 local db=$1 out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$db" -c "
SELECT
 (to_regclass('hollowgate_vtt.campaign_entity_folders') IS NOT NULL),
 (NOT has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.campaign_entity_folders','SELECT')),
 (to_regclass('hollowgate_vtt.narrative_content_folder_links') IS NOT NULL),
 (NOT has_table_privilege('hollowgate_api_runtime','hollowgate_vtt.narrative_content_folder_links','SELECT')),
 (to_regprocedure('hollowgate_vtt.list_owned_entity_folders(uuid,uuid,text)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.list_owned_entity_folders(uuid,uuid,text)','EXECUTE'),
 (to_regprocedure('hollowgate_vtt.delete_owned_entity_folder(uuid,uuid,uuid,boolean)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.delete_owned_entity_folder(uuid,uuid,uuid,boolean)','EXECUTE'),
 (to_regprocedure('hollowgate_vtt.copy_owned_narrative_content(uuid,uuid,text,uuid,uuid,uuid)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.copy_owned_narrative_content(uuid,uuid,text,uuid,uuid,uuid)','EXECUTE'),
 (to_regprocedure('hollowgate_vtt.unassign_owned_narrative_content(uuid,uuid,text,uuid)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.unassign_owned_narrative_content(uuid,uuid,text,uuid)','EXECUTE');") || return 1
 [[ $out == 't|t|t|t|t|t|t|t|t|t|t|t' ]]
}
`);
s=s.replace(/ for t in parity-185\.test\.mjs[^\n]*\\\n(?:  [^\n]*\\\n)*  campaign-folders-http\.test\.mjs; do/, ` for t in parity-186.test.mjs parity-185.test.mjs \\
  narrative-content-service.test.mjs narrative-content-contract.test.mjs narrative-content-http.test.mjs \\
  campaign-chat-service.test.mjs campaign-notes-http.test.mjs campaign-notes-service.test.mjs \\
  auth-http.test.mjs chapter-http-contract.test.mjs campaign-folders-http.test.mjs; do`);
const probeAnchor=` status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \\
  "\$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/dice-standard-styles") ||
  die 'public dice styles probe failed'
 [[ \$status == 401 ]] || die "public dice styles status differs: \$status"`;
if(!s.includes(probeAnchor))throw Error('probe anchor missing');
s=s.replace(probeAnchor,probeAnchor+`
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' \\
  "$BASE/vtt/campaign-entity-folders?campaignId=00000000-0000-4000-8000-000000000001&entityType=npc") ||
  die 'public entity folders probe failed'
 [[ $status == 401 ]] || die "public entity folders status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X PATCH \\
  -H 'Origin: https://www.hollowgate.quest' -H 'Content-Type: application/json' \\
  --data '{"folderId":null}' \\
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/narrative/npcs/00000000-0000-4000-8000-000000000002/folder") ||
  die 'public narrative folder probe failed'
 [[ $status == 401 ]] || die "public narrative folder status differs: $status"
 status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -X POST \\
  -H 'Origin: https://www.hollowgate.quest' \\
  "$BASE/vtt/campaigns/00000000-0000-4000-8000-000000000001/narrative/npcs/00000000-0000-4000-8000-000000000002/unassign") ||
  die 'public narrative unassign probe failed'
 [[ $status == 401 ]] || die "public narrative unassign status differs: $status"`);
const leftovers=s.split('\n').filter(line=>/185b|185B|parity-185\b/.test(line)&&
 !line.includes('BASELINE_API_TAG=hollowgate-api:parity-185b')&&
 !line.includes('parity-185.test.mjs'));
if(leftovers.length)throw Error('leftover 185 reference: '+leftovers[0]);
writeFileSync(dst,s);
console.log('wrote',dst);
