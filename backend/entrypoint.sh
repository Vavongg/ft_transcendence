#!/bin/sh
set -e

echo "[Backend] Application des migrations PostgreSQL..."
npx prisma migrate deploy --schema=src/prisma/schema

echo "[Backend] Base de données prête !"

exec "$@"