#!/usr/bin/env bash
# Create the candidate-only secrets on the Aruba VPS. Never prints contents.
# OAuth secrets, the Resend key and the private trial hash are NOT copied:
# compose mounts the existing staging files read-only.
set -Eeuo pipefail
umask 077
die(){ echo "SESSION_CANDIDATE_SECRETS_STOP: $*" >&2; exit 1; }
(( EUID == 0 )) || die 'approved sudo session required'
dir=${HG_CANDIDATE_SECRETS_DIR:-/opt/hollowgate-session-candidate/secrets}
[[ ! -e $dir ]] || die "secrets already exist at $dir; refusing to overwrite"
mkdir -p "$dir"
chown root:root "$dir"
chmod 700 "$dir"
generate(){
  local path=$1 owner=$2 bytes=$3
  [[ ! -e $path ]] || die "refusing to overwrite $path"
  openssl rand -hex "$bytes" > "$path"
  chown "$owner" "$path"
  chmod 600 "$path"
}
# PostgreSQL bootstrap superuser password (read by the postgres entrypoint as root).
generate "$dir/postgres_owner_password" root:root 24
# Dedicated staging application login used by the candidate API (UID 1001).
generate "$dir/candidate_db_password" 1001:1001 24
# HMAC key for login rate limiting (at least 32 bytes).
generate "$dir/auth_rate_limit_key" 1001:1001 32
echo "SESSION_CANDIDATE_SECRETS_OK dir=$dir (contents never printed)"
