#!/bin/sh

# Wait for postgres to be ready
echo "Waiting for postgres..."
while ! nc -z postgres 5432; do
  sleep 0.1
done
echo "PostgreSQL started"

# Run database initialization
echo "Initializing database..."
node initDb.js

# Start the server
echo "Starting server..."
exec node index.js
