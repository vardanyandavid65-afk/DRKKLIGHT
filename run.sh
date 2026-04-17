#!/usr/bin/env bash
# Run the whole DiplomaPlat stack locally:
#   1. Start Postgres (pgvector) via docker compose
#   2. Wait until Postgres is ready
#   3. Init DB tables (idempotent)
#   4. Embed articles for RAG (optional, skipped if --skip-embed)
#   5. Start server + client (concurrently)
#
# Usage:
#   ./run.sh                 # full run
#   ./run.sh --skip-embed    # skip article embedding step
#   ./run.sh --skip-init     # skip DB init

set -e

cd "$(dirname "$0")"

SKIP_INIT=false
SKIP_EMBED=false
for arg in "$@"; do
  case "$arg" in
    --skip-init)   SKIP_INIT=true ;;
    --skip-embed)  SKIP_EMBED=true ;;
  esac
done

# 1. Postgres
echo "▶ Starting Postgres (pgvector)..."
docker compose up -d postgres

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

# 4. Embed articles for RAG
if [ "$SKIP_EMBED" = false ]; then
  if [ -f server/.env ] && grep -q "^OPENAI_API_KEY=sk-" server/.env; then
    echo "▶ Embedding articles (RAG)..."
    (cd server && node scripts/ingestEmbeddings.js) || echo "  ! Embedding step failed, continuing anyway"
  else
    echo "▶ Skipping embedding (OPENAI_API_KEY not set in server/.env)"
  fi
fi

# 5. Start server + client
echo "▶ Starting server + client..."
exec npm run dev
