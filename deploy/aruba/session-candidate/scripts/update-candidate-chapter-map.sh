#!/usr/bin/env bash
# Install the private chapter-map migration, API and static UI in the isolated
# Session candidate only. No public/staging containers or database are changed.
set -Eeuo pipefail
umask 077
die(){ echo "CANDIDATE_MAP_STOP: $*" >&2; exit 1; }
(( EUID == 0 )) || die 'root required'
root=/opt/hollowgate-session-candidate
stage=/home/hgadmin/hg-turn-setup/chapter-map
project=hollowgate-session-candidate
api=$project-api-1
db=$project-postgres-1
edge=$project-edge-1
public=hollowgate-production-private-aruba-api-1
staging=hollowgate-auth-staging-aruba-auth-staging-1
gateway=hollowgate-staging-edge-caddy-1
source_pg=hollowgate-postgres-1
[[ -d $stage && ! -L $stage && -d $root && ! -L $root ]] || die 'candidate or stage absent'
cd "$stage"
sha256sum --status -c SHA256SUMS || die 'package checksum mismatch'
for name in "$api" "$db" "$edge" "$public" "$staging" "$gateway" "$source_pg"; do
 [[ $(docker inspect -f '{{.State.Running}}' "$name") == true ]] || die "required container stopped: $name"
done
for name in "$api" "$db" "$edge"; do
 [[ $(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$name") == "$project" ]] ||
  die "wrong project for $name"
done
[[ -f $root/compose.candidate.yaml && -f $root/compose.turn.yaml &&
   -f $root/api/src/index.mjs && -f $root/api/src/auth-http.mjs &&
   ! -L $root/api/src/index.mjs && ! -L $root/api/src/auth-http.mjs ]] ||
 die 'candidate deployment layout changed'
[[ -f $root/secrets/turn_shared_secret && ! -L $root/secrets/turn_shared_secret ]] ||
 die 'existing candidate TURN secret missing'
[[ $(docker exec "$api" node -p 'process.env.AUTH_VTT_CHAPTERS_ENABLED') == true &&
   $(docker exec "$api" node -p 'process.env.AUTH_VTT_TURN_ENABLED') == true ]] ||
 die 'candidate Chapters/TURN flags changed'
[[ $(docker exec "$api" node -e \
 "fetch('http://127.0.0.1:3000/ready').then(r=>console.log(r.status))") == 200 ]] ||
 die 'candidate API not ready'
[[ $(docker exec "$api" node -e \
 "fetch('http://127.0.0.1:3000/vtt/ice-credentials',{method:'POST',headers:{origin:'https://staging.hollowgate.quest'}}).then(r=>console.log(r.status))") == 401 ]] ||
 die 'candidate TURN not protected'
docker exec "$db" psql -X -At -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate_auth_test \
 -c "SELECT to_regclass('hollowgate_vtt.chapter_map_images') IS NULL,
   to_regclass('hollowgate_vtt.chapter_documents') IS NOT NULL" |
 grep -qx 't|t' || die 'candidate schema baseline changed'
readarray -t protected_before < <(
 for name in "$db" "$edge" "$public" "$staging" "$gateway" "$source_pg"; do
  docker inspect -f '{{.Id}}|{{.Image}}|{{.State.StartedAt}}' "$name"
 done
)
api_image=$(docker inspect -f '{{.Image}}' "$api")
docker image tag "$api_image" hollowgate-session-candidate-api:before-chapter-map
backup=$(mktemp -d "$root/.chapter-map-before.XXXXXXXX")
for file in index.mjs auth-http.mjs; do
 cp -p "$root/api/src/$file" "$backup/$file"
done
[[ ! -e $root/api/src/chapter-map-service.mjs ]] ||
 die 'chapter map service already present; do not repeat'
export HG_CANDIDATE_SECRETS_DIR=$root/secrets
export HG_STAGING_CONFIG_DIR=/opt/hollowgate/config
export HG_STAGING_GOOGLE_CLIENT_ID
export HG_STAGING_DISCORD_CLIENT_ID
HG_STAGING_GOOGLE_CLIENT_ID=$(docker exec "$api" node -p 'process.env.GOOGLE_OAUTH_CLIENT_ID')
HG_STAGING_DISCORD_CLIENT_ID=$(docker exec "$api" node -p 'process.env.DISCORD_OAUTH_CLIENT_ID')
export TURN_URLS='turn:turn.hollowgate.quest:3478?transport=udp,turns:turn.hollowgate.quest:5349?transport=tcp'
compose=(docker compose -p "$project" -f "$root/compose.candidate.yaml" -f "$root/compose.turn.yaml")
"${compose[@]}" config --quiet || die 'candidate Compose invalid'
changed=0
finished=0
rollback(){
 status=$?
 trap - EXIT
 if (( status != 0 && changed == 1 )); then
  cp -p "$backup/index.mjs" "$root/api/src/index.mjs"
  cp -p "$backup/auth-http.mjs" "$root/api/src/auth-http.mjs"
  rm -f "$root/api/src/chapter-map-service.mjs"
  docker image tag hollowgate-session-candidate-api:before-chapter-map hollowgate-session-candidate-api:local
  if "${compose[@]}" up -d --force-recreate --no-deps --no-build api >/dev/null 2>&1; then
   echo 'CANDIDATE_MAP_API_ROLLBACK_OK: previous API image restored' >&2
  else
   echo 'CANDIDATE_MAP_API_ROLLBACK_INCOMPLETE: inspect candidate API only' >&2
  fi
 fi
 exit "$status"
}
trap rollback EXIT
# Prebuild the candidate API before the database transaction; the current
# running container is untouched until after the migration commits.
install -m 644 api/index.mjs "$root/api/src/index.mjs"
install -m 644 api/auth-http.mjs "$root/api/src/auth-http.mjs"
install -m 644 api/chapter-map-service.mjs "$root/api/src/chapter-map-service.mjs"
changed=1
"${compose[@]}" build api >/dev/null
[[ $(docker inspect -f '{{.Image}}' "$api") == "$api_image" ]] ||
 die 'running API changed during prebuild'
# Existing staging login has independent explicit grants; copy the new
# candidate-only EXECUTE grants in the same SQL transaction as the migration.
{ sed '/^BEGIN;$/d; /^COMMIT;$/d' sql/002_chapter_map_images.sql
  cat sql/037_staging_database_role.sql
} |
 docker exec -i "$db" psql -X -q -v ON_ERROR_STOP=1 --single-transaction \
 -U hollowgate -d hollowgate_auth_test -f - >/dev/null ||
 die 'candidate SQL migration rolled back'
docker exec "$db" psql -X -At -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate_auth_test \
 -c "SELECT to_regclass('hollowgate_vtt.chapter_map_images') IS NOT NULL,
 has_function_privilege('hollowgate_auth_staging_app',
  'hollowgate_vtt.save_owned_chapter_map(uuid,uuid,uuid,text,integer,integer,bytea,bytea)','EXECUTE'),
 has_function_privilege('hollowgate_auth_staging_app',
  'hollowgate_vtt.read_member_chapter_map(uuid,uuid,uuid)','EXECUTE'),
 has_table_privilege('hollowgate_auth_staging_app','hollowgate_vtt.chapter_map_images','SELECT')" |
 grep -qx 't|t|t|f' || die 'candidate map schema/grants verification failed'
"${compose[@]}" up -d --no-deps --no-build api >/dev/null
ready=0
for n in {1..40}; do
 if docker exec "$api" node -e \
  "fetch('http://127.0.0.1:3000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
  >/dev/null 2>&1; then ready=1; break; fi
 sleep 1
done
[[ $ready == 1 ]] || die 'candidate API did not become ready'
[[ $(docker exec "$api" node -e \
 "fetch('http://127.0.0.1:3000/vtt/campaigns/00000000-0000-4000-8000-000000000001/chapter-maps/00000000-0000-4000-8000-000000000002/content').then(r=>console.log(r.status))") == 401 ]] ||
 die 'private map read not protected'
[[ $(docker exec "$api" node -e \
 "fetch('http://127.0.0.1:3000/vtt/ice-credentials',{method:'POST',headers:{origin:'https://staging.hollowgate.quest'}}).then(r=>console.log(r.status))") == 401 ]] ||
 die 'candidate TURN changed'
readarray -t protected_after < <(
 for name in "$db" "$edge" "$public" "$staging" "$gateway" "$source_pg"; do
  docker inspect -f '{{.Id}}|{{.Image}}|{{.State.StartedAt}}' "$name"
 done
)
[[ ${protected_before[*]} == "${protected_after[*]}" ]] ||
 die 'non-API container identity changed'
# The existing static installer retains the prior index and rejects collisions.
cp -p static/candidate-vtt-update.tar.gz /home/hgadmin/hg-turn-setup/candidate-vtt-update.tar.gz
bash "$stage/update-candidate-vtt.sh" || die 'candidate static update failed'
finished=1
trap - EXIT
echo "CANDIDATE_MAP_UPDATE_OK: candidate-only DB, API and VTT; previous API sources at $backup"
