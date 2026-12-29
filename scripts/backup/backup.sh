#!/bin/sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
POSTGRES_HOST="${POSTGRES_HOST:-postgres}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"

: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${PGPASSWORD:?PGPASSWORD is required}"

mkdir -p "${BACKUP_DIR}"

STAMP="$(date -u +"%Y%m%dT%H%M%SZ")"
TMP_FILE="${BACKUP_DIR}/${POSTGRES_DB}_${STAMP}.dump.tmp"
OUT_FILE="${BACKUP_DIR}/${POSTGRES_DB}_${STAMP}.dump"

trap 'rm -f "${TMP_FILE}"' EXIT

echo "[backup] Début de la sauvegarde de '${POSTGRES_DB}'..."
pg_dump \
  -h "${POSTGRES_HOST}" \
  -p "${POSTGRES_PORT}" \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  -Fc \
  --no-owner \
  --no-acl \
  -f "${TMP_FILE}"

# Vérifie que l'archive custom est lisible et complète avant de la publier
pg_restore -l "${TMP_FILE}" > /dev/null

mv "${TMP_FILE}" "${OUT_FILE}"
echo "[backup] OK : ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"

# Rotation : supprime les archives plus vieilles que BACKUP_RETENTION_DAYS jours
find "${BACKUP_DIR}" -type f -name "${POSTGRES_DB}_*.dump" -mtime +"${BACKUP_RETENTION_DAYS}" -exec rm -f {} +

COUNT="$(find "${BACKUP_DIR}" -type f -name "${POSTGRES_DB}_*.dump" | wc -l | tr -d ' ')"
echo "[backup] Archives conservées (rétention ${BACKUP_RETENTION_DAYS}j) : ${COUNT}"
