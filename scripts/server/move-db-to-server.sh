#!/usr/bin/env bash
# One-time move of the production database from Neon to the Postgres
# container on this server (service "db" in docker-compose.yml).
#
# Run on the server in the repository folder, after checking out the branch
# with the db service:   bash scripts/server/move-db-to-server.sh
#
# Steps: password in .env → start db → stop api/web (downtime starts) →
# pg_dump from Neon → pg_restore into db → compare row counts → DATABASE_URL
# in .env points to db → start everything (api applies new migrations).
# The Neon dump stays in /root/golf-db-move/ as a snapshot of the moment.
set -euo pipefail

cd "$(dirname "$0")/../.."
REPO=$(pwd)
ENV_FILE="$REPO/.env"
WORK=/root/golf-db-move
STAMP=$(date -u +%Y%m%d-%H%M%S)
IMAGE=postgres:17-alpine
if docker compose version >/dev/null 2>&1; then DC="docker compose"; else DC="docker-compose"; fi

say()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

[ -f "$ENV_FILE" ] || fail ".env not found in $REPO"
grep -q '^  db:' docker-compose.yml || fail "docker-compose.yml has no db service – check out the new branch first"

# Empty when the key is missing (grep finding nothing must not end the script).
env_get() { { grep -E "^$1=" "$ENV_FILE" || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }

say "Checking memory and disk"
free -h | sed -n '1,2p'
df -h / | tail -1
AVAIL_MB=$(free -m | awk '/^Mem:/ {print $7}')
[ "${AVAIL_MB:-0}" -ge 400 ] || fail "Less than 400 MB RAM available ($AVAIL_MB MB)"

# --- 1. Source: current Neon URL ---------------------------------------------
NEON_URL=$(env_get DATABASE_URL)
case "$NEON_URL" in
  *"@db:5432/"*) fail "DATABASE_URL already points to the local db – nothing to move" ;;
  postgres*://*) ;;
  *) fail "DATABASE_URL in .env is missing or not a postgres URL" ;;
esac
# pg_dump needs the direct endpoint, not the pooler.
NEON_DIRECT=$(printf '%s' "$NEON_URL" | sed 's/-pooler\././')

# --- 2. Password and names for the local db -------------------------------------
PG_USER=$(env_get POSTGRES_USER); PG_USER=${PG_USER:-golf}
PG_DB=$(env_get POSTGRES_DB); PG_DB=${PG_DB:-challengepoint}
PG_PASSWORD=$(env_get POSTGRES_PASSWORD)
if [ -z "$PG_PASSWORD" ]; then
  PG_PASSWORD=$(openssl rand -hex 24)
  {
    echo ""
    echo "# Local PostgreSQL (service db), added $STAMP"
    echo "POSTGRES_USER=$PG_USER"
    echo "POSTGRES_PASSWORD=$PG_PASSWORD"
    echo "POSTGRES_DB=$PG_DB"
  } >> "$ENV_FILE"
  echo "Generated POSTGRES_PASSWORD and added it to .env"
fi

say "Checking the Neon server version"
VERSION=$(docker run --rm -e PGURL="$NEON_DIRECT" $IMAGE sh -c 'psql "$PGURL" -Atc "show server_version_num"')
MAJOR=$((VERSION / 10000))
echo "Neon: PostgreSQL $MAJOR"
[ "$MAJOR" -le 17 ] || fail "Neon runs PostgreSQL $MAJOR – newer than $IMAGE"

# --- 3. Start the local db ------------------------------------------------------
say "Starting the db container"
$DC up -d db
for i in $(seq 1 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' golf_db 2>/dev/null)" = healthy ] && break
  sleep 2
  [ "$i" -eq 60 ] && fail "golf_db did not become healthy (docker logs golf_db)"
done
EXISTING=$(docker exec golf_db psql -U "$PG_USER" -d "$PG_DB" -Atc "select count(*) from information_schema.tables where table_schema='public'")
[ "$EXISTING" = 0 ] || fail "The local database already has $EXISTING tables – stopping so nothing is overwritten"

# --- 4. Downtime: stop the app ----------------------------------------------------
say "Stopping api and web (downtime starts)"
$DC stop api web

# --- 5. Dump from Neon ----------------------------------------------------------
mkdir -p "$WORK"; chmod 700 "$WORK"
DUMP="neon-$STAMP.dump"
say "Dumping Neon (this is the final state)"
docker run --rm -e PGURL="$NEON_DIRECT" -v "$WORK":/out $IMAGE \
  sh -c "pg_dump --format=custom --no-owner --no-acl --file=/out/$DUMP \"\$PGURL\""
chmod 600 "$WORK/$DUMP"
ls -lh "$WORK/$DUMP"

# --- 6. Restore into the local db ---------------------------------------------------
say "Restoring into golf_db"
docker cp "$WORK/$DUMP" golf_db:/tmp/restore.dump
set +e
docker exec golf_db pg_restore -U "$PG_USER" -d "$PG_DB" --no-owner --no-acl --exit-on-error /tmp/restore.dump
RESTORE=$?
set -e
docker exec golf_db rm -f /tmp/restore.dump
if [ "$RESTORE" -ne 0 ]; then
  echo "pg_restore with --exit-on-error failed – retrying without it (Neon-specific objects can fail harmlessly)"
  docker exec golf_db psql -U "$PG_USER" -d "$PG_DB" -v ON_ERROR_STOP=1 -c "drop schema public cascade; create schema public;"
  docker cp "$WORK/$DUMP" golf_db:/tmp/restore.dump
  docker exec golf_db pg_restore -U "$PG_USER" -d "$PG_DB" --no-owner --no-acl /tmp/restore.dump || true
  docker exec golf_db rm -f /tmp/restore.dump
fi

# --- 7. Compare row counts --------------------------------------------------------
say "Comparing row counts (Neon → local)"
TABLES="users teams team_members coach_player_links training_lessons lesson_assignments journey_templates player_development_plans practice_slots messages activity_events _prisma_migrations"
MISMATCH=0
for t in $TABLES; do
  q="select count(*) from \"$t\""
  remote=$(docker run --rm -e PGURL="$NEON_DIRECT" $IMAGE sh -c "psql \"\$PGURL\" -Atc '$q'" 2>/dev/null || echo "-")
  local_=$(docker exec golf_db psql -U "$PG_USER" -d "$PG_DB" -Atc "$q" 2>/dev/null || echo "-")
  mark=ok; [ "$remote" = "$local_" ] || { mark=DIFF; MISMATCH=1; }
  printf '  %-28s neon=%-8s local=%-8s %s\n' "$t" "$remote" "$local_" "$mark"
done
[ "$MISMATCH" -eq 0 ] || fail "Row counts differ – .env NOT changed, Neon still active. Start the app again with: $DC up -d"

# --- 8. Switch DATABASE_URL -----------------------------------------------------------
say "Switching DATABASE_URL to the local db"
cp "$ENV_FILE" "$WORK/env-before-move-$STAMP"
chmod 600 "$WORK/env-before-move-$STAMP"
NEW_URL="postgresql://$PG_USER:$PG_PASSWORD@db:5432/$PG_DB"
sed -i "s|^DATABASE_URL=.*|DATABASE_URL=$NEW_URL|" "$ENV_FILE"
grep -q "^DATABASE_URL=$NEW_URL$" "$ENV_FILE" || fail "Could not update DATABASE_URL in .env"

# --- 9. Start everything -----------------------------------------------------------------
say "Starting the stack (the api applies new migrations)"
$DC up -d
for i in $(seq 1 60); do
  if docker logs golf_api 2>&1 | grep -q "API listening"; then break; fi
  sleep 2
  [ "$i" -eq 60 ] && { docker logs --tail 50 golf_api; fail "API did not start – see log above"; }
done
docker exec golf_api printenv DATABASE_URL | grep -q "@db:5432/" || fail "API still uses the old DATABASE_URL"
docker exec golf_db psql -U "$PG_USER" -d "$PG_DB" -Atc \
  "select migration_name from _prisma_migrations order by finished_at desc nulls last limit 3"

say "Done"
echo "Database: golf_db (volume golf_pgdata). Backups: $REPO/backups (nightly, container golf_db_backup)."
echo "Neon snapshot of the move: $WORK/$DUMP"
echo "Old .env: $WORK/env-before-move-$STAMP"
