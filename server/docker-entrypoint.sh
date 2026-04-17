#!/bin/sh

# If using local docker-compose postgres, wait for it
if [ -z "$DATABASE_URL" ]; then
  echo "Waiting for postgres..."
  while ! nc -z postgres 5432; do
    sleep 0.1
  done
  echo "PostgreSQL started"
fi

# Run database initialization
echo "Initializing database..."
node initDb.js

# Start the server
echo "Starting server..."
exec node index.js
