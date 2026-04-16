#!/usr/bin/env bash
# Run the whole DiplomaPlat stack locally:
#   1. Start Postgres (pgvector) + Piston via docker compose
#   2. Wait until Postgres is ready
#   3. Init DB tables (idempotent)
#   4. Install Piston language runtimes (idempotent)
#   5. Embed articles for RAG (optional, skipped if --skip-embed)
#   6. Start server + client (concurrently)
#
# Usage:
#   ./run.sh                 # full run
#   ./run.sh --skip-embed    # skip article embedding step
#   ./run.sh --skip-init     # skip DB init
#   ./run.sh --skip-piston   # skip Piston runtime install

set -e

cd "$(dirname "$0")"

SKIP_INIT=false
SKIP_EMBED=false
SKIP_PISTON=false
for arg in "$@"; do
  case "$arg" in
    --skip-init)   SKIP_INIT=true ;;
    --skip-embed)  SKIP_EMBED=true ;;
    --skip-piston) SKIP_PISTON=true ;;
  esac
done

# 1. Postgres + Piston
echo "▶ Starting Postgres (pgvector) + Piston..."
docker compose up -d postgres piston

# 2. Wait for Postgres to be ready
echo "▶ Waiting for Postgres to accept connections..."
for i in {1..30}; do
  if docker exec diploma-postgres pg_isready -U admin -d diplomadb >/dev/null 2>&1; then
    echo "  ✓ Postgres ready"
    break
  fi
  sleep 1
  if [ "$i" = "30" ]; then
    echo "  ✗ Postgres did not become ready in time"
    exit 1
  fi
done

# 3. Init DB (creates tables + pgvector extension)
if [ "$SKIP_INIT" = false ]; then
  echo "▶ Initializing database..."
  (cd server && node initDb.js)
fi

# 4. Install Piston language runtimes (idempotent — skips if already installed)
if [ "$SKIP_PISTON" = false ]; then
  echo "▶ Installing Piston language runtimes..."
  PISTON_HOST=http://localhost:2000 ./server/scripts/install-piston-runtimes.sh \
    || echo "  ! Piston runtime install step failed, continuing anyway"
fi

# 5. Embed articles for RAG
if [ "$SKIP_EMBED" = false ]; then
  if [ -f server/.env ] && grep -q "^OPENAI_API_KEY=sk-" server/.env; then
    echo "▶ Embedding articles (RAG)..."
    (cd server && node scripts/ingestEmbeddings.js) || echo "  ! Embedding step failed, continuing anyway"
  else
    echo "▶ Skipping embedding (OPENAI_API_KEY not set in server/.env)"
  fi
fi

# 6. Start server + client
echo "▶ Starting server + client..."
exec npm run dev
