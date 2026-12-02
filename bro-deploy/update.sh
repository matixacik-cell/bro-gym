#!/usr/bin/env bash
# bro-gym fork: get the newest version from GitHub and restart on it.
#
#   ./update.sh
#
# Order keeps downtime to the few seconds a container restart takes:
# 1. back up the database, 2. pull main, 3. build the new images while the
# old app keeps serving, 4. swap containers. Database migrations run by
# themselves when the new server starts, the way upstream SparkyFitness does it.
set -euo pipefail
cd "$(dirname "$0")"
# Override only for testing, e.g. COMPOSE="docker-compose -p brogym-test".
COMPOSE="${COMPOSE:-docker compose}"

BRANCH="${BRANCH:-main}"

echo "1/4 Backing up first..."
./backup.sh

echo "2/4 Pulling the latest $BRANCH..."
git -C .. fetch origin "$BRANCH"
before="$(git -C .. rev-parse HEAD)"
# --ff-only refuses to mix in local edits; it stops here instead of making a mess.
git -C .. merge --ff-only "origin/$BRANCH"
after="$(git -C .. rev-parse HEAD)"
if [ "$before" = "$after" ] && [ "${FORCE:-}" != "1" ]; then
  echo "Already up to date ($after). Nothing to do. (FORCE=1 ./update.sh rebuilds anyway.)"
  exit 0
fi

echo "3/4 Building new images (the app stays up meanwhile)..."
$COMPOSE build --pull

echo "4/4 Restarting on the new version..."
$COMPOSE up -d --remove-orphans --wait --wait-timeout 300

# Old image layers pile up on every update; drop the unused ones.
docker image prune -f >/dev/null
docker builder prune -f --filter until=168h >/dev/null || true

echo "Updated $before -> $after"
$COMPOSE ps
