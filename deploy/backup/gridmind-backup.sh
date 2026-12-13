#!/bin/sh
# Nightly database backup: dump the gridmind schema, upload it off-site.
#
# Off-site means off Oracle: if the account is suspended, the backups must not
# go with it. Uploads go to an rclone remote (Cloudflare R2's free 10 GB fits
# years of dumps). Set it up once with `rclone config` as a remote named "r2".
#
# Keeps 7 daily dumps and 4 weekly (Sunday) ones remotely, 3 locally.
# Run by gridmind-backup.timer; run by hand to test. Restoring is covered in
# deploy/README.md; try it once before trusting any of this.
set -eu

COMPOSE_DIR="${COMPOSE_DIR:-/opt/gridmind/deploy}"
LOCAL_DIR="${LOCAL_DIR:-/var/backups/gridmind}"
REMOTE="${REMOTE:-r2:gridmind-backups}"

stamp="$(date -u +%Y-%m-%d)"
file="$LOCAL_DIR/gridmind-$stamp.dump"
mkdir -p "$LOCAL_DIR"

# -Fc: compressed, and pg_restore can restore selectively from it.
docker compose --project-directory "$COMPOSE_DIR" exec -T postgres \
    pg_dump --username postgres --dbname gridmind --schema gridmind --format custom \
    > "$file.partial"
mv "$file.partial" "$file"

rclone copyto "$file" "$REMOTE/daily/$(basename "$file")"
if [ "$(date -u +%u)" = "7" ]; then
    rclone copyto "$file" "$REMOTE/weekly/$(basename "$file")"
fi

rclone delete --min-age 8d "$REMOTE/daily"
rclone delete --min-age 29d "$REMOTE/weekly"
find "$LOCAL_DIR" -name 'gridmind-*.dump' -mtime +2 -delete

echo "backup ok: $(basename "$file") ($(du -h "$file" | cut -f1))"
