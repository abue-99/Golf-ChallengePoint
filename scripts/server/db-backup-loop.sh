#!/bin/sh
# Runs in the db-backup container: one dump right after start (if none from
# today exists), then every night at BACKUP_AT_UTC_MINUTES after midnight UTC.
# Dumps older than BACKUP_KEEP_DAYS are deleted. Errors never stop the loop.

KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
AT="${BACKUP_AT_UTC_MINUTES:-150}"
mkdir -p /backups

backup() {
  stamp=$(date -u +%Y%m%d-%H%M)
  file="/backups/challengepoint-$stamp.dump"
  if pg_dump --format=custom --no-owner --no-acl --file="$file.part"; then
    mv "$file.part" "$file"
    size=$(du -h "$file" | cut -f1)
    echo "$(date -u +%FT%TZ) backup ok: $file ($size)"
    date -u +%FT%TZ > /backups/last-success.txt
  else
    rm -f "$file.part"
    echo "$(date -u +%FT%TZ) backup FAILED" >&2
  fi
  find /backups -name 'challengepoint-*.dump' -mtime +"$KEEP_DAYS" -delete
}

today=$(date -u +%Y%m%d)
if ! ls /backups/challengepoint-"$today"-*.dump >/dev/null 2>&1; then
  backup
fi

while true; do
  now=$(( $(date -u +%H | sed 's/^0//') * 60 + $(date -u +%M | sed 's/^0//') ))
  wait=$(( (AT - now + 1440) % 1440 ))
  [ "$wait" -eq 0 ] && wait=1440
  echo "$(date -u +%FT%TZ) next backup in $wait min"
  sleep $(( wait * 60 ))
  backup
done
