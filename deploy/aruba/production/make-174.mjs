import {readFileSync,writeFileSync} from 'node:fs';

const rename=s=>s
 .replaceAll('session-parity-173','session-parity-174')
 .replaceAll('SESSION_PARITY_173','SESSION_PARITY_174')
 .replaceAll('hg_session_parity_173','hg_session_parity_174');

let s=readFileSync('deploy/aruba/production/release-session-parity-173.sh','utf8');

const replaceOnce=(from,to)=>{
 if(!s.includes(from))throw Error('Missing block: '+from.slice(0,80));
 s=s.replace(from,to);
};

replaceOnce(
` [[ $(docker inspect -f '{{.Config.Image}}' "$API") == "$BASELINE_IMAGE" ]] ||
  die 'API baseline image differs'
 EXPECTED_IMAGE=$(docker inspect -f '{{.Image}}' "$API")
 [[ $EXPECTED_IMAGE == "$BASELINE_IMAGE_ID" ]] || die 'API baseline image id differs'`,
` EXPECTED_IMAGE=$(docker inspect -f '{{.Image}}' "$API")
 [[ $EXPECTED_IMAGE == "$BASELINE_IMAGE_ID" ]] || die 'API baseline image id differs'`);

replaceOnce(
` schema_preconditions || die 'production schema preconditions differ'

 local note_triggers apply_082
 note_triggers=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c \\
  "SELECT coalesce(string_agg(t.tgname,',' ORDER BY t.tgname),'') FROM pg_trigger t
   JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='hollowgate_vtt' AND NOT t.tgisinternal
   AND c.relname IN ('campaign_notes','campaign_note_folders')
   AND t.tgname IN ('campaign_changed_notes','campaign_changed_note_folders');") ||
  die 'note trigger query failed'
 case "$note_triggers" in
  '') apply_082=1 ;;
  'campaign_changed_note_folders,campaign_changed_notes') apply_082=0 ;;
  *) die "partial note change triggers: $note_triggers" ;;
 esac
`,
` verify_schema hollowgate >/dev/null ||
  die 'production schema differs from expected post-migration state'
`);

replaceOnce(
` echo "SESSION_PARITY_173_PREFLIGHT_OK apply082=$apply_082 image=$NEW_IMAGE_ID"`,
` echo "SESSION_PARITY_173_PREFLIGHT_OK image=$NEW_IMAGE_ID"`);

replaceOnce(
` apply_migrations "$CLONE_DB" "$BACKUP/rehearsal" || die 'migration rehearsal failed'
 verify_schema "$CLONE_DB" > "$BACKUP/rehearsal-schema.log" ||`,
` verify_schema "$CLONE_DB" > "$BACKUP/rehearsal-schema.log" ||`);

replaceOnce(
` sql_changed=1
 if (( apply_082 )); then
  docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \\
   < "$ROOT/082_vtt_campaign_note_change_events.sql" > "$BACKUP/082.log" 2>&1 ||
   die 'live SQL 082 failed'
 fi
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \\
  < "$ROOT/083_vtt_campaign_note_revisions.sql" > "$BACKUP/083.log" 2>&1 ||
  die 'live SQL 083 failed'
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \\
  < "$ROOT/002_chapter_map_images.sql" > "$BACKUP/002.log" 2>&1 ||
  die 'live SQL 002 failed'
 verify_schema hollowgate > "$BACKUP/schema-after.log" ||
  { cat "$BACKUP/schema-after.log" >&2; die 'live schema verification failed'; }
 echo 'SESSION_PARITY_173_SQL_OK'`,
` verify_schema hollowgate > "$BACKUP/schema-before-api.log" ||
  { cat "$BACKUP/schema-before-api.log" >&2; die 'live schema verification failed'; }
 echo 'SESSION_PARITY_174_SQL_ALREADY_INSTALLED'`);

replaceOnce(
` echo "SESSION_PARITY_173_RELEASE_OK: backup=$BACKUP apply082=$apply_082 image=$NEW_IMAGE_ID"`,
` echo "SESSION_PARITY_173_RELEASE_OK: backup=$BACKUP image=$NEW_IMAGE_ID"`);

s=rename(s);
for(const token of ['session-parity-173','SESSION_PARITY_173','hg_session_parity_173'])
 if(s.includes(token))throw Error('release 174 still contains '+token);
writeFileSync('deploy/aruba/production/release-session-parity-174.sh',s);

let p=rename(readFileSync('deploy/aruba/production/package-session-parity-173.mjs','utf8'));
for(const token of ['session-parity-173','SESSION_PARITY_173','hg_session_parity_173'])
 if(p.includes(token))throw Error('package 174 still contains '+token);
writeFileSync('deploy/aruba/production/package-session-parity-174.mjs',p);
console.log('generated 174 scripts');
