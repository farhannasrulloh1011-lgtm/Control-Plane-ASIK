#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."

echo "==> Starting embedded Postgres..."
node scripts/dev-db.mjs > /tmp/asik-devdb.log 2>&1 &
DB_PID=$!
sleep 30

echo "==> Building API..."
npm run build --workspace=apps/api

echo "==> Starting API..."
node apps/api/dist/main.js > /tmp/asik-api.log 2>&1 &
API_PID=$!
sleep 6

echo "==> Running simulation..."
node scripts/simulate.mjs

echo "==> Done. Press Ctrl+C to stop processes."
wait $DB_PID $API_PID
