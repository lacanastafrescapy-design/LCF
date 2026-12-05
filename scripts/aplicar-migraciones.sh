#!/usr/bin/env bash
# Aplica las migraciones de supabase/migrations que todavía no se aplicaron en la base indicada.
# Cada archivo corre en una transacción: si falla, no queda nada a medias.
# Una migración ya aplicada que cambió de contenido detiene todo (no se editan migraciones).
#
# Uso: DATABASE_URL=postgres://... bash scripts/aplicar-migraciones.sh
set -euo pipefail
export PGOPTIONS="-c client_min_messages=warning"

: "${DATABASE_URL:?Falta DATABASE_URL}"
PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -t -A)

"${PSQL[@]}" <<'SQL'
create schema if not exists lcf_control;
create table if not exists lcf_control.migraciones (
  archivo text primary key,
  sha256 text not null,
  aplicada_en timestamptz not null default now()
);
revoke all on schema lcf_control from public;
SQL

aplicadas=0
for ruta in $(ls supabase/migrations/*.sql | sort); do
  archivo=$(basename "$ruta")
  hash=$(sha256sum "$ruta" | cut -d' ' -f1)
  previo=$("${PSQL[@]}" -c "select sha256 from lcf_control.migraciones where archivo = '$archivo'")
  if [ -n "$previo" ]; then
    if [ "$previo" != "$hash" ]; then
      echo "ERROR: $archivo ya estaba aplicada y su contenido cambió. Creá una migración nueva." >&2
      exit 1
    fi
    continue
  fi
  echo "Aplicando $archivo"
  {
    cat "$ruta"
    echo
    echo "insert into lcf_control.migraciones (archivo, sha256) values ('$archivo', '$hash');"
  } | "${PSQL[@]}" --single-transaction -f -
  aplicadas=$((aplicadas + 1))
done
echo "Migraciones nuevas aplicadas: $aplicadas"
