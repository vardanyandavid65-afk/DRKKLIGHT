#!/usr/bin/env bash
# Installs language runtimes into the self-hosted Piston instance.
# Piston's container starts with zero languages installed; run this once
# after `docker compose up` (or any time you add new languages).
#
# Usage:
#   ./server/scripts/install-piston-runtimes.sh
#   PISTON_HOST=http://localhost:2000 ./server/scripts/install-piston-runtimes.sh

set -e

PISTON_HOST="${PISTON_HOST:-http://localhost:2000}"

# Languages used by challenges / playground. Add more here as needed.
LANGUAGES=(
  "javascript"
  "python"
)

echo "Waiting for Piston at $PISTON_HOST ..."
for i in {1..30}; do
  if curl -sf "$PISTON_HOST/api/v2/runtimes" >/dev/null; then
    break
  fi
  sleep 1
done

for lang in "${LANGUAGES[@]}"; do
  echo "Installing $lang ..."
  curl -sf -X POST "$PISTON_HOST/api/v2/packages" \
    -H "Content-Type: application/json" \
    -d "{\"language\":\"$lang\",\"version\":\"*\"}" \
    && echo " ok" \
    || echo " FAILED (already installed?)"
done

echo
echo "Installed runtimes:"
curl -s "$PISTON_HOST/api/v2/runtimes"
echo
