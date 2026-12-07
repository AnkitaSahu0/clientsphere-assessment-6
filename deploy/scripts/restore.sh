#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
echo "[restore] Restoring ${BACKUP_FILE} into PostgreSQL..."
gunzip -c "${BACKUP_FILE}" | docker compose exec -T postgres psql -U "${POSTGRES_USER:-clientsphere}" -d "${POSTGRES_DB:-clientsphere}"
echo "[restore] Verifying core record counts..."
docker compose exec -T postgres psql -U "${POSTGRES_USER:-clientsphere}" -d "${POSTGRES_DB:-clientsphere}" -c "SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM contacts) AS contacts, (SELECT count(*) FROM opportunities) AS opportunities;"
echo "[restore] Restore verified."
