#!/usr/bin/env bash
# Read-only production preflight for the Session parity release.
# Prints no secrets: only container names/images, mounts, non-secret flags,
# schema capability names and public endpoint status codes.
set -Eeuo pipefail
(( EUID == 0 )) || { echo 'sudo required'; exit 1; }
OUT=/home/hgadmin/hg-turn-setup/preflight-production-session-parity.out
: > "$OUT"
chown hgadmin:hgadmin "$OUT"
chmod 600 "$OUT"
exec > >(tee "$OUT") 2>&1
BASE=https://www.hollowgate.quest
echo '== public =='
curl -fsS --max-time 20 "$BASE/vtt/" | grep -oE 'assets/index-[^"]+\.(js|css)' | head -4 || true
for path in /health /ready /vtt/; do
  printf 'GET %s -> ' "$path"
  curl -sS --max-time 20 -o /dev/null -w '%{http_code}\n' "$BASE$path" || true
done
printf 'POST /vtt/ice-credentials -> '
curl -sS --max-time 20 -o /dev/null -w '%{http_code}\n' -X POST "$BASE/vtt/ice-credentials" || true
printf 'GET /vtt/signaling -> '
curl -sS --max-time 20 -o /dev/null -w '%{http_code}\n' "$BASE/vtt/signaling" || true
echo '== containers =='
docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Label "com.docker.compose.project"}}' | sort
echo '== production api containers =='
for c in $(docker ps --format '{{.Names}}' | grep -E 'api' | grep -Ev 'staging|candidate' | sort); do
  echo "-- $c"
  docker inspect -f 'image={{.Config.Image}} imageId={{.Image}} project={{index .Config.Labels "com.docker.compose.project"}} created={{.Created}}' "$c" 2>&1
  docker inspect -f '{{range .Mounts}}{{.Source}} -> {{.Destination}} ({{.Type}}){{"\n"}}{{end}}' "$c" 2>&1 | head -20
  echo 'flags:'
  docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$c" 2>&1 \
    | grep -E '^(AUTH_|VTT_|TURN_|ICE_|SIGNALING_|SESSION_|GAME_)' \
    | grep -Ev '(SECRET|TOKEN|PASSWORD|KEY|HASH|CREDENTIAL)' | sort | head -120 || true
done
echo '== postgres capabilities =='
PG=$(docker ps --format '{{.Names}}' | grep -E 'postgres' | grep -Ev 'staging|candidate' | head -1 || true)
echo "pg=$PG"
if [[ -n "$PG" ]]; then
  docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \
    "SELECT 'chapter_map_images_table='||(to_regclass('hollowgate_vtt.chapter_map_images') IS NOT NULL);" \
    -c "SELECT 'relevant_functions='||coalesce(string_agg(proname,',' ORDER BY proname),'') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='hollowgate_vtt' AND (proname ILIKE '%revision%' OR proname ILIKE '%chapter_map%' OR proname ILIKE '%signaling%' OR proname ILIKE '%session%');" 2>&1 | head -30
fi
echo '== turn =='
docker ps --format '{{.Names}}\t{{.Image}}\t{{.Ports}}' | grep -i turn | head -10 || true
ss -lntup 2>/dev/null | grep -E ':(3478|5349)\b' | head -10 || true
echo '== releases/backups =='
ls -1 /opt/hollowgate/releases 2>/dev/null | tail -12 || true
ls -1 /opt/hollowgate/backups 2>/dev/null | tail -10 || true
echo '== source head =='
git -C /opt/hollowgate/aruba-source log -1 --oneline 2>&1 || true
echo 'PREFLIGHT_SESSION_PARITY_DONE'
