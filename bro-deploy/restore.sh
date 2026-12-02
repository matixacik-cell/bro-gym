#!/usr/bin/env bash
# bro-gym fork: put a backup from ./backup.sh back into the database.
# Everything in the database now is REPLACED by what is in the backup.
#
#   ./restore.sh backups/brogym-20261201-031500.dump
#
# On a brand new server: start the stack once first (docker compose up -d)
# with the SAME .env as the old server, so the database users exist, then run this.
set -euo pipefail
cd "$(dirname "$0")"
# Override only for testing, e.g. COMPOSE="docker-compose -p brogym-test".
COMPOSE="${COMPOSE:-docker compose}"

DUMP="${1:-}"
if [ -z "$DUMP" ] || [ ! -s "$DUMP" ]; then
  echo "Usage: ./restore.sh backups/<file>.dump   (newest: $(ls -t backups/*.dump 2>/dev/null | head -1))" >&2
  exit 1
fi

if [ "${YES:-}" != "1" ]; then
  read -r -p "This replaces ALL current gym data with $DUMP. Type yes to go on: " answer
  [ "$answer" = "yes" ] || { echo "Stopped, nothing changed."; exit 1; }
fi

echo "Stopping the app so nothing writes while restoring..."
$COMPOSE stop sparkyfitness-frontend sparkyfitness-server

echo "Restoring $DUMP ..."
# --clean --if-exists drops each object before re-creating it from the dump.
$COMPOSE exec -T sparkyfitness-db \
  sh -c 'pg_restore --clean --if-exists --single-transaction -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <"$DUMP"

uploads="${DUMP%.dump}-uploads.tar.gz"
if [ -f "$uploads" ]; then
  echo "Restoring uploaded pictures from $uploads ..."
  mkdir -p data
  tar -xzf "$uploads" -C data
fi

echo "Starting the app again (it re-checks migrations on start)..."
$COMPOSE up -d --wait sparkyfitness-server sparkyfitness-frontend
echo "Restore done."
