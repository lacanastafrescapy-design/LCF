#!/usr/bin/env bash
# Da de alta al primer usuario Dueño a partir de una cuenta ya creada en Supabase Auth.
# Solo funciona una vez (la base lo impide si ya hay usuarios).
#
# Uso: DATABASE_URL=... EMAIL=... NOMBRE="..." bash scripts/crear-primer-duenio.sh
set -euo pipefail
export PGOPTIONS="-c client_min_messages=warning"
: "${DATABASE_URL:?Falta DATABASE_URL}"
: "${EMAIL:?Falta EMAIL}"
: "${NOMBRE:?Falta NOMBRE}"
PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -t -A -v email="$EMAIL" -v nombre="$NOMBRE")

cuentas=$("${PSQL[@]}" <<'SQL'
select count(*) from auth.users where lower(email) = lower(trim(:'email'));
SQL
)
if [ "$cuentas" != "1" ]; then
  echo "ERROR: no hay una cuenta en Supabase Auth con ese correo. Creala en Authentication → Users." >&2
  exit 1
fi

"${PSQL[@]}" <<'SQL'
select lcf.crear_primer_duenio(id, email, trim(:'nombre'))
  from auth.users
 where lower(email) = lower(trim(:'email'));
SQL
echo "Listo: el usuario quedó como Dueño."
