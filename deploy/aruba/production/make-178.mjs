import {readFileSync,writeFileSync} from 'node:fs';

let s=readFileSync('deploy/aruba/production/release-map-draft-177.sh','utf8');
const replaceOnce=(from,to)=>{
 if(!s.includes(from))throw Error('Missing block: '+from.slice(0,120));
 s=s.replace(from,to);
};

replaceOnce(
`sql_definition(){
 local db=\${1:-hollowgate}
 docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \\
  "SELECT pg_get_functiondef('hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)'::regprocedure);"
}
verify_new_sql(){
 local db=$1 def
 def=$(sql_definition "$db") || return 1
 [[ $def == *"RETURN v_doc;"* && $def != *"UPDATE hollowgate_vtt.chapter_documents SET payload=v_doc"* ]] || return 1
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \\
  "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)','EXECUTE');") == t ]]
}
verify_old_sql(){
 local db=\${1:-hollowgate} def
 def=$(sql_definition "$db") || return 1
 [[ $def == *"UPDATE hollowgate_vtt.chapter_documents SET payload=v_doc"* ]] || return 1
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \\
  "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)','EXECUTE');") == t ]]
}`,
`sql_definition(){
 local db=\${1:-hollowgate}
 docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \\
  "SELECT pg_get_functiondef('hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)'::regprocedure);"
}
chapter_save_definition(){
 local db=\${1:-hollowgate}
 docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \\
  "SELECT pg_get_functiondef('hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb)'::regprocedure);"
}
verify_map_draft_sql(){
 local db=$1 def
 def=$(sql_definition "$db") || return 1
 [[ $def == *"RETURN v_doc;"* && $def != *"UPDATE hollowgate_vtt.chapter_documents SET payload=v_doc"* ]] || return 1
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \\
  "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)','EXECUTE');") == t ]]
}
verify_save_old_sql(){
 local db=\${1:-hollowgate} def
 def=$(chapter_save_definition "$db") || return 1
 [[ $def != *"DELETE FROM hollowgate_vtt.chapter_map_images"* ]] || return 1
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \\
  "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb)','EXECUTE');") == t ]]
}
verify_save_new_sql(){
 local db=$1 def
 def=$(chapter_save_definition "$db") || return 1
 [[ $def == *"DELETE FROM hollowgate_vtt.chapter_map_images"* ]] || return 1
 [[ $(docker exec "$PG" psql -XAt -U hollowgate -d "$db" -c \\
  "SELECT has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_chapter_document(uuid,uuid,uuid,jsonb)','EXECUTE');") == t ]]
}`);

replaceOnce(
`restore_sql(){
 [[ -f "$ROOT/rollback_002_chapter_map_draft.sql" ]] || return 1
 docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \\
  "SELECT 1" >/dev/null || return 1
 verify_old_sql hollowgate && return 0
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \\
  < "$ROOT/rollback_002_chapter_map_draft.sql" > "$BACKUP/sql-rollback.log" 2>&1 || return 1
 verify_old_sql hollowgate
}`,
`restore_sql(){
 [[ -f "$ROOT/rollback_004_chapter_map_cleanup.sql" ]] || return 1
 docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \\
  "SELECT 1" >/dev/null || return 1
 verify_save_old_sql hollowgate && return 0
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \\
  < "$ROOT/rollback_004_chapter_map_cleanup.sql" > "$BACKUP/sql-rollback.log" 2>&1 || return 1
 verify_save_old_sql hollowgate
}`);

replaceOnce(
`  local def
  def=$(sql_definition hollowgate) || die 'database unavailable'
  if [[ $def != *"UPDATE hollowgate_vtt.chapter_documents SET payload=v_doc"* ]]; then
   sql_changed=1
  fi`,
`  verify_map_draft_sql hollowgate || die 'database map function differs'
  local def
  def=$(chapter_save_definition hollowgate) || die 'database unavailable'
  if [[ $def == *"DELETE FROM hollowgate_vtt.chapter_map_images"* ]]; then
   sql_changed=1
  fi`);

replaceOnce(
` verify_old_sql hollowgate || die 'save_owned_chapter_map baseline differs'`,
` verify_map_draft_sql hollowgate || die 'save_owned_chapter_map draft baseline differs'
 verify_save_old_sql hollowgate || die 'save_owned_chapter_document baseline differs'`);

replaceOnce(
` < "$ROOT/003_chapter_map_draft.sql" > "$BACKUP/rehearsal-003.log" 2>&1 ||
  die 'migration rehearsal failed'
 verify_new_sql "$CLONE_DB" || die 'rehearsal schema verification failed'`,
` < "$ROOT/004_chapter_map_cleanup.sql" > "$BACKUP/rehearsal-004.log" 2>&1 ||
  die 'migration rehearsal failed'
 verify_map_draft_sql "$CLONE_DB" || die 'rehearsal map schema verification failed'
 verify_save_new_sql "$CLONE_DB" || die 'rehearsal chapter-save verification failed'`);

replaceOnce(
` < "$ROOT/003_chapter_map_draft.sql" > "$BACKUP/003.log" 2>&1 ||
  die 'live SQL 003 failed'
 verify_new_sql hollowgate || die 'live schema verification failed'`,
` < "$ROOT/004_chapter_map_cleanup.sql" > "$BACKUP/004.log" 2>&1 ||
  die 'live SQL 004 failed'
 verify_map_draft_sql hollowgate || die 'live map schema verification failed'
 verify_save_new_sql hollowgate || die 'live chapter-save verification failed'`);

replaceOnce(
` verify_new_sql hollowgate || die 'final SQL verification failed'`,
` verify_map_draft_sql hollowgate || die 'final map SQL verification failed'
 verify_save_new_sql hollowgate || die 'final chapter-save verification failed'`);

replaceOnce(
`OLD_INDEX=0b098a4841458de72ad52fe283106458f00a231f529bd7a48a64c2832a75d9eb
NEW_INDEX=ce3104bcf381e2ab193197afc4521a973200f91e45379e0bdf12398c9485e301`,
`OLD_INDEX=ce3104bcf381e2ab193197afc4521a973200f91e45379e0bdf12398c9485e301
NEW_INDEX=6ab9d7d38e24b9d5314ae91ef05dd218c7ed65dc84f610c4b3a38d580424dd72`);

s=s.replaceAll('map-draft-177','map-draft-178')
 .replaceAll('MAP_DRAFT_177','MAP_DRAFT_178')
 .replaceAll('hg_map_draft_177','hg_map_draft_178');
for(const token of ['map-draft-177','MAP_DRAFT_177','hg_map_draft_177','003_chapter_map_draft','verify_new_sql','verify_old_sql'])
 if(s.includes(token))throw Error('release 178 still contains '+token);
writeFileSync('deploy/aruba/production/release-map-draft-178.sh',s);
console.log('generated 178 release');
