#!/usr/bin/env bash
# Miandar Khedmat — backup (Phase 7).
# Creates timestamped artifacts in BACKUP_DIR:
#   db-<timestamp>.sql.dump   (pg_dump custom format)
#   media-<timestamp>.tar.gz  (public + private media volumes, if present)
#   manifest-<timestamp>.txt  (what was captured, host, git commit if known)
#
# Usage (inside the compose network or anywhere pg_dump + DATABASE_URL work):
#   DATABASE_URL=postgresql://... ./scripts/backup.sh [--dry-run]
#   BACKUP_DIR=/var/backups/miandar ./scripts/backup.sh
# With Docker:  docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > db.dump
# (the script itself is host-agnostic; it never deletes anything)
set -euo pipefail

DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
MANIFEST="$BACKUP_DIR/manifest-$TS.txt"

plan() {
  echo "[backup] dir=$BACKUP_DIR ts=$TS dry_run=$DRY_RUN"
  echo "[backup] would run: pg_dump -Fc -f $BACKUP_DIR/db-$TS.sql.dump \"\$DATABASE_URL\""
  echo "[backup] would run: tar -czf $BACKUP_DIR/media-$TS.tar.gz <media dirs> (when present)"
  echo "[backup] would write: $MANIFEST"
}

if [ "$DRY_RUN" = "1" ]; then
  plan
  echo "[backup] dry-run only — nothing written"
  exit 0
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set. Refusing to guess credentials." >&2
  exit 1
fi
command -v pg_dump >/dev/null 2>&1 || { echo "ERROR: pg_dump not found on PATH." >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
DB_FILE="$BACKUP_DIR/db-$TS.sql.dump"
pg_dump -Fc -f "$DB_FILE" "$DATABASE_URL"
chmod 600 "$DB_FILE"

MEDIA_FILE=""
MEDIA_DIRS=()
for d in "${MEDIA_PUBLIC_DIR:-}" "${MEDIA_PRIVATE_DIR:-}" /data/media-public /data/media-private ./data/media-public ./data/media-private; do
  [ -n "$d" ] && [ -d "$d" ] && MEDIA_DIRS+=("$d")
done
if [ "${#MEDIA_DIRS[@]}" -gt 0 ]; then
  MEDIA_FILE="$BACKUP_DIR/media-$TS.tar.gz"
  tar -czf "$MEDIA_FILE" "${MEDIA_DIRS[@]}"
  chmod 600 "$MEDIA_FILE"
fi

GIT_COMMIT="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
{
  echo "timestamp=$TS"
  echo "host=$(hostname)"
  echo "git=$GIT_COMMIT"
  echo "db=$DB_FILE ($(stat -c %s "$DB_FILE" 2>/dev/null || stat -f %z "$DB_FILE" 2>/dev/null || echo '?') bytes)"
  echo "media=${MEDIA_FILE:-none}"
  sha256sum "${DB_FILE}" ${MEDIA_FILE:+"$MEDIA_FILE"} 2>/dev/null || true
} > "$MANIFEST"

echo "[backup] wrote $DB_FILE"
[ -n "$MEDIA_FILE" ] && echo "[backup] wrote $MEDIA_FILE"
echo "[backup] wrote $MANIFEST"
echo "[backup] ship these OFF the server (encrypted) and test restores regularly — see DEPLOYMENT.md §5."
