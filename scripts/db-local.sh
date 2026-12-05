#!/usr/bin/env bash
# Levanta un PostgreSQL local y descartable para correr las pruebas de base de datos.
# Uso: npm run db:local   (luego: npm run test:db)
set -euo pipefail

PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DATA_DIR="${DATA_DIR:-$PWD/.tmp/pg}"
PORT="${PGPORT:-54329}"

# PostgreSQL no corre como root: en ese caso usa el usuario del sistema "postgres".
COMO=()
if [ "$(id -u)" -eq 0 ]; then
  DATA_DIR="${DATA_DIR_ROOT:-/tmp/lcf-pg}"
  COMO=(runuser -u postgres --)
fi

if [ ! -d "$DATA_DIR" ]; then
  mkdir -p "$DATA_DIR"
  [ ${#COMO[@]} -gt 0 ] && chown postgres "$DATA_DIR"
  "${COMO[@]}" "$PGBIN/initdb" -D "$DATA_DIR" -U postgres --auth=trust >/dev/null
fi

if ! "${COMO[@]}" "$PGBIN/pg_ctl" -D "$DATA_DIR" status >/dev/null 2>&1; then
  "${COMO[@]}" "$PGBIN/pg_ctl" -D "$DATA_DIR" -o "-p $PORT -k /tmp" -l "$DATA_DIR/server.log" start >/dev/null
fi

echo "PostgreSQL local listo en el puerto $PORT"
echo "DATABASE_URL=postgres://postgres@localhost:$PORT/postgres"
