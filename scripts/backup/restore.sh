#!/bin/sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
POSTGRES_HOST="${POSTGRES_HOST:-postgres}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"

: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${PGPASSWORD:?PGPASSWORD is required}"

ARG="${1:-latest}"

if [ "${ARG}" = "latest" ] || [ -z "${ARG}" ]; then
  TARGET="$(ls -1t "${BACKUP_DIR}"/*.dump 2>/dev/null | head -n 1 || true)"
  if [ -z "${TARGET}" ]; then
    echo "[restore] ERREUR : aucun fichier .dump trouvé dans ${BACKUP_DIR}." >&2
    exit 1
  fi
elif [ -f "${ARG}" ]; then
  TARGET="${ARG}"
elif [ -f "${BACKUP_DIR}/$(basename "${ARG}")" ]; then
  TARGET="${BACKUP_DIR}/$(basename "${ARG}")"
else
  echo "[restore] ERREUR : archive introuvable (${ARG})." >&2
  exit 1
fi

echo "[restore] Vérification d'intégrité de ${TARGET}..."
pg_restore -l "${TARGET}" > /dev/null

echo "[restore] Restauration dans '${POSTGRES_DB}'..."
pg_restore \
  -h "${POSTGRES_HOST}" \
  -p "${POSTGRES_PORT}" \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  --clean \
  --if-exists \
  --no-owner \
  --no-acl \
  --exit-on-error \
  --single-transaction \
  "${TARGET}"

echo "[restore] OK : base '${POSTGRES_DB}' restaurée depuis ${TARGET}."
