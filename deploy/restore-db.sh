#!/bin/sh
# Puts a copy made by backup-db.sh back in place of the database.
# Usage: ./restore-db.sh <copy>
# Leaves the panel stopped, so that the right version can be started next. The replaced database
# stays in the volume as before-restore.db.
set -eu

copy=${1:?usage: ./restore-db.sh <copy>}
[ -s "$copy" ] || { echo "Not found or empty: $copy" >&2; exit 1; }
case $copy in /*) ;; *) copy=$PWD/$copy ;; esac
cd "$(dirname "$0")"

docker compose stop server
docker compose run --rm --no-deps -T server sh -c 'cat > /data/.restore.db' < "$copy"
# The copy is checked before anything is replaced.
docker compose run --rm --no-deps -T server node --input-type=module - <<'JS'
import { existsSync, renameSync, rmSync } from 'node:fs';
import Database from 'better-sqlite3';
const current = '/data/home-dash.db';
const incoming = '/data/.restore.db';
const copy = new Database(incoming, { fileMustExist: true });
const result = copy.pragma('integrity_check', { simple: true });
const { n } = copy.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get();
copy.close();
if (result !== 'ok' || n === 0) throw new Error('This file is not a good copy of the database.');
if (existsSync(current)) {
  // Brings what is still in the -wal into the main file, so that one file holds everything.
  const old = new Database(current);
  old.pragma('wal_checkpoint(TRUNCATE)');
  old.close();
  renameSync(current, '/data/before-restore.db');
}
for (const end of ['-wal', '-shm']) rmSync(current + end, { force: true });
renameSync(incoming, current);
JS
echo "Database restored. The panel is stopped: start it with docker compose up -d"
