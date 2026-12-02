#!/usr/bin/env bash
# bro-gym fork: make bro-deploy/.env with fresh random secrets.
#
#   ./make-env.sh <domain> [acme-email] [timezone]
#   ./make-env.sh gym.example.com you@example.com Europe/Prague
#
# Secrets are made on this machine with openssl and written straight into
# .env (readable only by you). They are never printed in full.
set -euo pipefail
cd "$(dirname "$0")"

DOMAIN="${1:-}"
EMAIL="${2:-}"
TZ_VALUE="${3:-Etc/UTC}"

if [ -z "$DOMAIN" ]; then
  echo "Usage: ./make-env.sh <domain> [acme-email] [timezone]" >&2
  exit 1
fi
case "$DOMAIN" in
  http://* | https://* | */*) echo "Give the domain only, like gym.example.com (no https://, no slash)." >&2; exit 1 ;;
esac
if [ -e .env ]; then
  echo ".env already exists. It holds the database password, so it is never overwritten." >&2
  echo "To start over on a server with NO data yet, delete .env by hand and run this again." >&2
  exit 1
fi
command -v openssl >/dev/null || { echo "openssl is missing: sudo apt-get install -y openssl" >&2; exit 1; }

# Only hex characters, so the values are safe in .env, URLs and shell.
DB_PASSWORD="$(openssl rand -hex 24)"
APP_DB_PASSWORD="$(openssl rand -hex 24)"
API_KEY="$(openssl rand -hex 32)" # 64 hex characters, as the server expects
AUTH_SECRET="$(openssl rand -hex 32)"

umask 077
tmp="$(mktemp .env.XXXXXX)"
# '|' can not appear in a domain, email or time zone, so it is a safe sed separator.
sed \
  -e "s|^BRO_DOMAIN=.*|BRO_DOMAIN=${DOMAIN}|" \
  -e "s|^ACME_EMAIL=.*|ACME_EMAIL=${EMAIL}|" \
  -e "s|^TZ=.*|TZ=${TZ_VALUE}|" \
  -e "s|^SPARKY_FITNESS_DB_PASSWORD=.*|SPARKY_FITNESS_DB_PASSWORD=${DB_PASSWORD}|" \
  -e "s|^SPARKY_FITNESS_APP_DB_PASSWORD=.*|SPARKY_FITNESS_APP_DB_PASSWORD=${APP_DB_PASSWORD}|" \
  -e "s|^SPARKY_FITNESS_API_ENCRYPTION_KEY=.*|SPARKY_FITNESS_API_ENCRYPTION_KEY=${API_KEY}|" \
  -e "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=${AUTH_SECRET}|" \
  .env.example >"$tmp"
mv "$tmp" .env
chmod 600 .env

mask() { printf '%s…(%s chars)' "${1:0:4}" "${#1}"; }
echo "Wrote $(pwd)/.env (only your user can read it):"
echo "  BRO_DOMAIN=${DOMAIN}"
echo "  ACME_EMAIL=${EMAIL:-<none>}"
echo "  TZ=${TZ_VALUE}"
echo "  SPARKY_FITNESS_DB_PASSWORD=$(mask "$DB_PASSWORD")"
echo "  SPARKY_FITNESS_APP_DB_PASSWORD=$(mask "$APP_DB_PASSWORD")"
echo "  SPARKY_FITNESS_API_ENCRYPTION_KEY=$(mask "$API_KEY")"
echo "  BETTER_AUTH_SECRET=$(mask "$AUTH_SECRET")"
echo "Keep a copy of .env somewhere safe (a password manager): backups need it."
