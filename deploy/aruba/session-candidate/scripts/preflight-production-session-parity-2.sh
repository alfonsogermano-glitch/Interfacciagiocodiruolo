#!/usr/bin/env bash
# Read-only production preflight #2 for the Session parity release.
# Prints no secret values: only container/image metadata, module hashes,
# non-secret runtime settings, schema names and public endpoint status.
set -Eeuo pipefail
(( EUID == 0 )) || { echo 'sudo required'; exit 1; }
OUT=/home/hgadmin/hg-turn-setup/preflight-production-session-parity-2.out
: > "$OUT"
chown hgadmin:hgadmin "$OUT"
chmod 600 "$OUT"
exec > >(tee "$OUT") 2>&1
API=hollowgate-production-private-aruba-api-1
PG=hollowgate-postgres-1
CAND=hollowgate-session-candidate-api-1
CDB=hollowgate-session-candidate-postgres-1
DB=hollowgate

echo '== production api identity =='
docker inspect -f 'project={{index .Config.Labels "com.docker.compose.project"}} service={{index .Config.Labels "com.docker.compose.service"}} working_dir={{index .Config.Labels "com.docker.compose.project.working_dir"}} config_files={{index .Config.Labels "com.docker.compose.project.config_files"}} image={{.Config.Image}} id={{.Image}} user={{.Config.User}}' "$API"
echo '== production api selected env =='
docker exec "$API" node -e 'for (const k of ["PGHOST","PGPORT","PGUSER","PGDATABASE","POSTGRES_PASSWORD_FILE","AUTH_HMAC_KEY_FILE","AUTH_RATE_LIMIT_KEY_FILE","TURN_URLS","TURN_SHARED_SECRET_FILE","GOOGLE_OAUTH_CLIENT_ID","DISCORD_OAUTH_CLIENT_ID","AUTH_ORIGIN","PORT","AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED","AUTH_VTT_SIGNALING_ENABLED","AUTH_VTT_GAME_SESSION_ENABLED","AUTH_VTT_TURN_ENABLED"]) console.log(k+"="+(process.env[k]??"<unset>"))' 2>&1
echo '== production api module resolution =='
docker exec "$API" node -e 'const {createRequire}=require("module");const r=createRequire("/app/package.json");console.log(JSON.stringify(require("/app/package.json").dependencies));for(const m of ["ws","jose","pg","argon2"]){try{console.log(m,r.resolve(m))}catch(e){console.log(m,"MISSING")}}' 2>&1
echo '== production api src count =='
docker exec "$API" sh -c 'ls /app/src/*.mjs | wc -l' 2>&1
echo '== production image tag inventory =='
docker image ls --format '{{.Repository}}:{{.Tag}} {{.ID}} {{.CreatedSince}}' | grep -E 'hollowgate-api|hollowgate-session-candidate-api' | sort | head -40
echo '== candidate api image identity =='
docker image inspect -f 'id={{.Id}} created={{.Created}} user={{.Config.User}} cmd={{json .Config.Cmd}}' hollowgate-session-candidate-api:local 2>&1
docker inspect -f 'container_image={{.Image}}' "$CAND" 2>&1
docker run --rm --network none --entrypoint sh hollowgate-session-candidate-api:local -c 'cat /app/package.json; ls -d /app/node_modules/ws /app/node_modules/jose /app/node_modules/argon2 2>&1; find /app/src -maxdepth 1 -type f -name "*.mjs" | wc -l' 2>&1
echo '== candidate api src hash comparison =='
tmp=$(mktemp -d)
docker run --rm --network none --entrypoint sh hollowgate-session-candidate-api:local -c 'cd /app/src && sha256sum *.mjs' | awk '{print $2" "$1}' | sort > "$tmp/cand.txt"
sort /home/hgadmin/hg-turn-setup/local-api-src-hashes.txt > "$tmp/local.txt"
if diff -u "$tmp/local.txt" "$tmp/cand.txt"; then echo 'SOURCE_HASHES_MATCH_LOCAL_HEAD'; else echo 'SOURCE_HASHES_DIFFER'; fi

echo '== production schema capability checks =='
docker exec "$PG" psql -XAt -U hollowgate -d "$DB" <<'SQL'
SELECT 'chapter_documents='||(to_regclass('hollowgate_vtt.chapter_documents') IS NOT NULL);
SELECT 'chapter_map_images='||(to_regclass('hollowgate_vtt.chapter_map_images') IS NOT NULL);
SELECT 'campaign_notes_edit_revision_col='||EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='hollowgate_vtt' AND table_name='campaign_notes' AND column_name='edit_revision');
SELECT 'trigger:'||c.relname||':'||t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hollowgate_vtt' AND NOT t.tgisinternal AND c.relname IN ('campaign_notes','campaign_note_folders') ORDER BY 1;
SELECT 'func:'||p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='hollowgate_vtt' AND p.proname IN ('chapter_owner_authorized','save_owned_chapter_map','read_member_chapter_map','bump_campaign_note_revision','member_campaign_note_revision','save_member_campaign_note_if_revision','notify_campaign_change','save_member_campaign_note','list_member_campaign_notes_ui','save_owned_chapter_document','list_member_chapter_documents') ORDER BY 1;
SELECT 'role:'||rolname FROM pg_roles WHERE rolname IN ('hollowgate_api_runtime','hollowgate_auth_app') ORDER BY 1;
SELECT 'auth_app_member_of_runtime='||pg_has_role('hollowgate_auth_app','hollowgate_api_runtime','MEMBER');
SQL
echo '== schema diff (candidate vs production named objects) =='
flist() {
  docker exec "$1" psql -XAt -U hollowgate -d "$2" -c \
    "SELECT 'f:'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='hollowgate_vtt' ORDER BY 1"
}
flist "$PG" "$DB" > "$tmp/prod-f.txt"
flist "$CDB" hollowgate_auth_test > "$tmp/cand-f.txt"
echo '-- functions only candidate has --'
comm -13 "$tmp/prod-f.txt" "$tmp/cand-f.txt" | head -80
echo '-- functions only production has --'
comm -23 "$tmp/prod-f.txt" "$tmp/cand-f.txt" | head -80
tlist() {
  docker exec "$1" psql -XAt -U hollowgate -d "$2" -c \
    "SELECT 't:'||c.relname||':'||c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hollowgate_vtt' AND c.relkind IN ('r','p','v','m') ORDER BY 1"
}
tlist "$PG" "$DB" > "$tmp/prod-t.txt"
tlist "$CDB" hollowgate_auth_test > "$tmp/cand-t.txt"
echo '-- tables only candidate has --'
comm -13 "$tmp/prod-t.txt" "$tmp/cand-t.txt" | head -80
echo '-- tables only production has --'
comm -23 "$tmp/prod-t.txt" "$tmp/cand-t.txt" | head -80
echo '-- triggers only candidate has --'
trlist() {
  docker exec "$1" psql -XAt -U hollowgate -d "$2" -c \
    "SELECT 'g:'||c.relname||':'||t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hollowgate_vtt' AND NOT t.tgisinternal ORDER BY 1"
}
trlist "$PG" "$DB" > "$tmp/prod-g.txt"
trlist "$CDB" hollowgate_auth_test > "$tmp/cand-g.txt"
comm -13 "$tmp/prod-g.txt" "$tmp/cand-g.txt" | head -80
echo '-- triggers only production has --'
comm -23 "$tmp/prod-g.txt" "$tmp/cand-g.txt" | head -80
rm -rf "$tmp"

echo '== turn configuration metadata =='
stat -c '%n uid=%u gid=%g mode=%a size=%s' /opt/hollowgate/config/turn_api_shared_secret /opt/hollowgate/config/turn_shared_secret 2>&1
if cmp -s /opt/hollowgate/config/turn_api_shared_secret /opt/hollowgate/config/turn_shared_secret; then echo 'TURN_SECRET_PAIR_MATCH=true'; else echo 'TURN_SECRET_PAIR_MATCH=false'; fi
getent hosts turn.hollowgate.quest 2>&1 | head -5 || true
echo '== production compose directory =='
wd=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$API")
echo "wd=$wd"
ls -la "$wd" 2>&1 | head -40
echo '== production env file keys (names only) =='
if [[ -f "$wd/config/production.env" ]]; then
  sed -n 's/^\([A-Z0-9_]*\)=.*/\1/p' "$wd/config/production.env" | sort
else
  echo 'production.env not at expected path'
fi
echo 'PREFLIGHT2_SESSION_PARITY_DONE'
