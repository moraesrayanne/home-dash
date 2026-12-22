#!/bin/sh
# Consistent copy of the database, with the panel running. Prints nothing secret.
# Usage: ./backup-db.sh <destination file, outside the repository>
# The photos and HD_ENCRYPTION_KEY are not in it.
set -eu
umask 077

dest=${1:?usage: ./backup-db.sh <destination file>}
[ ! -e "$dest" ] || { echo "Already exists: $dest" >&2; exit 1; }
case $dest in /*) ;; *) dest=$PWD/$dest ;; esac
cd "$(dirname "$0")"

# The copy is made in the volume (/tmp of the container is memory) and then streamed out.
inside=/data/.backup-$$.db
trap 'docker compose exec -T server rm -f "$inside" || true' EXIT
docker compose exec -T server node --input-type=module - "$inside" <<'JS'
import Database from 'better-sqlite3';
const path = process.argv[2];
const db = new Database('/data/home-dash.db', { fileMustExist: true });
await db.backup(path);
db.close();
const copy = new Database(path);
// A single file: without this the copy would need its -wal next to it.
copy.pragma('journal_mode = DELETE');
const result = copy.pragma('integrity_check', { simple: true });
copy.close();
if (result !== 'ok') throw new Error(`integrity_check: ${result}`);
JS
docker compose exec -T server cat "$inside" > "$dest.partial"
mv "$dest.partial" "$dest"
echo "Copy made and checked: $dest"
