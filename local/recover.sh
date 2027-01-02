#!/bin/sh
set -eu
umask 077
src=${LEGACY:-/legacy}
out=${OUT:-/var/lib/postgresql/data}
sql=${LOCAL:-/local}/export.sql
work=$(mktemp -d)
cleanup(){
  if [ -f "$work/db/postmaster.pid" ] && [ -f "$work/started" ]; then
    pg_ctl -D "$work/db" -m fast -w stop || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT
rm -f "$out/next.json"
if [ ! -f "$src/PG_VERSION" ]; then
  [ -z "$(ls -A "$src")" ] || exit 1
  echo '{}' > "$out/next.json"
  echo "No legacy volume data found."
else
  [ "$(cat "$src/PG_VERSION")" = 16 ] || exit 1
  [ -z "$(find "$src" -type l -print)" ] || exit 1
  manifest(){
    (cd "$1"; find . -type f -exec sha256sum {} + | sort)
  }
  stable=no
  for attempt in 1 2 3; do
    rm -rf "$work/db"
    mkdir -m 700 "$work/db"
    manifest "$src" > "$work/before"
    cp -R "$src/." "$work/db/" || continue
    manifest "$work/db" > "$work/copy"
    manifest "$src" > "$work/after"
    if cmp -s "$work/before" "$work/copy" && cmp -s "$work/copy" "$work/after"; then
      stable=yes
      break
    fi
  done
  [ "$stable" = yes ] || { echo "Legacy database changing. Stop old demo and retry."; exit 1; }
  rm -f "$work/db/postmaster.pid"
  chmod 700 "$work/db"
  touch "$work/started"
  pg_ctl -D "$work/db" -l "$work/log" -o "-h 127.0.0.1 -c unix_socket_directories='' -p 55440 -c default_transaction_read_only=on" -w start || { cat "$work/log"; exit 1; }
  PGPASSWORD=local_nila psql -X -qAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55440 -U nila -d nila_demo -f "$sql" > "$out/next.json"
  [ "$(wc -l < "$out/next.json")" -eq 1 ] || { echo "Expected one Nila owner"; exit 1; }
  echo "Legacy Nila snapshot ready."
fi
mv "$out/next.json" "$out/nila.json"
