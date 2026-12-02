#!/usr/bin/env bash
# bro-gym fork: dump the database (and uploaded pictures) into
# bro-deploy/backups/, then delete backups older than 14 days.
#
#   ./backup.sh
#
# Nightly at 03:15, as the user that runs docker (crontab -e), one line:
#   15 3 * * * /home/YOU/bro-gym/bro-deploy/backup.sh >> /home/YOU/bro-gym/bro-deploy/backups/backup.log 2>&1
#
# Restore one with ./restore.sh backups/<file>.dump
set -euo pipefail
cd "$(dirname "$0")"
# Override only for testing, e.g. COMPOSE="docker-compose -p brogym-test".
COMPOSE="${COMPOSE:-docker compose}"

umask 077 # backups hold everyone's data: owner-only files
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p backups
chmod 700 backups

dump="backups/brogym-${STAMP}.dump"
# pg_dump runs inside the database container with its own user and database
# name, so no password ever leaves the container. -Fc = compressed custom format.
$COMPOSE exec -T sparkyfitness-db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' >"${dump}.part"
# A dump that is empty or cut short must never replace a good one.
if [ ! -s "${dump}.part" ]; then
  rm -f "${dump}.part"
  echo "$(date) backup FAILED: empty dump" >&2
  exit 1
fi
mv "${dump}.part" "$dump"

# Profile pictures and exercise images live on disk, not in the database.
if [ -d data/uploads ]; then
  tar -czf "backups/brogym-${STAMP}-uploads.tar.gz" -C data uploads
fi

find backups -maxdepth 1 -name 'brogym-*' -type f -mtime "+$((KEEP_DAYS - 1))" -delete

echo "$(date) backup OK: $dump ($(du -h "$dump" | cut -f1))"
