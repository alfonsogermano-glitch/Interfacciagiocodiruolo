#!/usr/bin/env bash
# Rotate the shared trial Basic Auth without restarting any service.
set -Eeuo pipefail
umask 077
die(){ printf 'TRIAL_AUTH_STOP: %s\n' "$*" >&2; exit 1; }
(( EUID == 0 )) || die 'Run with sudo'
[[ -t 0 ]] || die 'Interactive VPS terminal required'
file=/opt/hollowgate/config/auth_trial_hash
gateways=(hollowgate-session-candidate-edge-1 hollowgate-staging-edge-caddy-1 hollowgate-staging-private-edge-caddy-1)
[[ -f $file && ! -L $file ]] || die 'Expected trial hash file missing'
[[ $(stat -c '%u:%a' "$file") == '0:600' ]] || die 'Unexpected trial hash owner or mode'
for name in "${gateways[@]}"; do
  [[ $(docker inspect -f '{{.State.Running}}' "$name") == true ]] || die "Gateway unavailable: $name"
  [[ $(docker inspect -f '{{.Config.Image}}' "$name") == caddy:2.10.2-alpine ]] || die "Unexpected gateway image: $name"
  docker exec "$name" caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 ||
    die "Current gateway configuration invalid: $name"
done
printf 'Nuova password trial (minimo 20 caratteri, diversa dalla precedente): '
IFS= read -r -s password
printf '\n'
(( ${#password} >= 20 )) || { unset password; die 'Password too short'; }
printf 'Ripeti la password: '
IFS= read -r -s confirmation
printf '\n'
[[ $password == "$confirmation" ]] || { unset password confirmation; die 'Passwords differ'; }
unset confirmation
hash=$(printf '%s\n' "$password" | docker run --rm -i caddy:2.10.2-alpine caddy hash-password --algorithm bcrypt)
unset password
[[ $hash =~ ^\$2[aby]\$[0-9][0-9]\$[./A-Za-z0-9]{53}$ ]] || die 'Invalid bcrypt output'
backup=$(mktemp /opt/hollowgate/config/.auth-trial-backup.XXXXXXXX)
cp "$file" "$backup"
chmod 600 "$backup"
updated=0
restore(){
  local status=$?
  trap - EXIT
  if (( updated == 1 )); then
    cat "$backup" > "$file"
    for name in "${gateways[@]}"; do
      docker exec "$name" caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 ||
        printf 'TRIAL_AUTH_ROLLBACK_RELOAD_FAILED: %s\n' "$name" >&2
    done
    printf 'TRIAL_AUTH_ROLLBACK: old hash restored; investigate gateway status\n' >&2
  fi
  rm -f "$backup"
  exit "$status"
}
trap restore EXIT
# Keep the inode because Docker file secrets bind-mount this host file.
printf 'tester %s\n' "$hash" > "$file"
unset hash
updated=1
for name in "${gateways[@]}"; do
  docker exec "$name" caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 ||
    die "New configuration invalid: $name"
  docker exec "$name" caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 ||
    die "Reload failed: $name"
  [[ $(docker inspect -f '{{.State.Running}}' "$name") == true ]] ||
    die "Gateway stopped: $name"
done
updated=0
rm -f "$backup"
trap - EXIT
echo 'TRIAL_AUTH_ROTATED_OK: three gateways reloaded without recreation'
