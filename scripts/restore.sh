#!/usr/bin/env bash
# Miandar Khedmat — restore (Phase 7).
# Restores a pg_dump custom-format file created by scripts/backup.sh into
# RESTORE_TARGET_URL. Deliberately hard to run by accident:
#   * requires CONFIRM_RESTORE=miandar
#   * requires RESTORE_TARGET_URL (never defaults to DATABASE_URL implicitly)
#   * --clean (drop existing objects) additionally requires RESTORE_CLEAN=1
#
# Usage:
#   CONFIRM_RESTORE=miandar RESTORE_TARGET_URL=postgresql://.../miandar_restore \
#     ./scripts/restore.sh ./backups/db-<ts>.sql.dump [--dry-run]
# Recommended drill: restore into a scratch database, run migrations check
# (API /health/ready), verify row counts, then promote. Media tarballs are
# extracted manually into the media volumes (see DEPLOYMENT.md §5).
set -euo pipefail

DRY_RUN=0
FILE=""
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --clean) RESTORE_CLEAN=1 ;;
    -*) echo "unknown argument: $arg" >&2; exit 2 ;;
    *) FILE="$arg" ;;
  esac
done

if [ -z "$FILE" ]; then
  echo "usage: CONFIRM_RESTORE=miandar RESTORE_TARGET_URL=... $0 <db-dump> [--dry-run] [--clean]" >&2
  exit 2
fi
if [ "$DRY_RUN" = "1" ]; then
  echo "[restore] dry-run: pg_restore --dbname=\"\$RESTORE_TARGET_URL\" ${RESTORE_CLEAN:+--clean} \"$FILE\""
  echo "[restore] dry-run only — nothing executed"
  exit 0
fi

[ "${CONFIRM_RESTORE:-}" = "miandar" ] || { echo "ERROR: set CONFIRM_RESTORE=miandar to proceed." >&2; exit 1; }
[ -n "${RESTORE_TARGET_URL:-}" ] || { echo "ERROR: RESTORE_TARGET_URL is not set." >&2; exit 1; }
[ -f "$FILE" ] || { echo "ERROR: dump file not found: $FILE" >&2; exit 1; }
command -v pg_restore >/dev/null 2>&1 || { echo "ERROR: pg_restore not found on PATH." >&2; exit 1; }
if [ "${RESTORE_CLEAN:-0}" = "1" ]; then
  CLEAN_FLAG="--clean --if-exists"
else
  CLEAN_FLAG=""
fi

echo "[restore] target host: $(echo "$RESTORE_TARGET_URL" | sed -E 's#(postgresql://)[^/@]*@#\1***@#')"
echo "[restore] restoring $FILE (clean=${RESTORE_CLEAN:-0}) ..."
# shellcheck disable=SC2086
pg_restore --dbname="$RESTORE_TARGET_URL" $CLEAN_FLAG --no-owner --no-privileges "$FILE"
echo "[restore] done. Now: boot the API against this DB (/health/ready), verify counts,"
echo "[restore] restore media tarball into the volumes, then cut over deliberately."
