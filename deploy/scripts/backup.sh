#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/clientsphere_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
echo "[backup] Dumping PostgreSQL database to ${OUT_FILE}..."
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-clientsphere}" -d "${POSTGRES_DB:-clientsphere}" --clean --if-exists | gzip > "${OUT_FILE}"
ls -lh "${OUT_FILE}"
echo "[backup] Completed successfully."
