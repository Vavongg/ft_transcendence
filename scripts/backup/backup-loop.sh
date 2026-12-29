#!/bin/sh
set -eu

POSTGRES_HOST="${POSTGRES_HOST:-postgres}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
BACKUP_INTERVAL_SECONDS="${BACKUP_INTERVAL_SECONDS:-86400}"

trap 'echo "[backup] Arrêt demandé."; exit 0' TERM INT

echo "[backup] Attente de PostgreSQL (${POSTGRES_HOST}:${POSTGRES_PORT})..."
until pg_isready -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" > /dev/null 2>&1; do
  sleep 2
done

# Première sauvegarde immédiate au démarrage du conteneur
/scripts/backup.sh || echo "[backup] Échec de la sauvegarde initiale."

while true; do
  echo "[backup] Prochaine sauvegarde dans ${BACKUP_INTERVAL_SECONDS}s."
  sleep "${BACKUP_INTERVAL_SECONDS}" &
  wait $! || true
  /scripts/backup.sh || echo "[backup] Échec de la sauvegarde planifiée."
done
