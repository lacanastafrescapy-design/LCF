#!/usr/bin/env node
// Hook PreToolUse (Bash): rechaza comandos peligrosos antes de que corran.
// Salida 2 = bloquear y explicarle el motivo a Claude Code.
import { readFileSync } from "node:fs";

const entrada = JSON.parse(readFileSync(0, "utf8"));
const comando = String(entrada?.tool_input?.command ?? "");

const reglas = [
  [
    /drizzle-kit\s+push/,
    "No usar drizzle-kit push: los cambios de esquema van como migración SQL en supabase/migrations.",
  ],
  [
    /supabase\s+db\s+(push|reset)\b.*--linked|supabase\s+db\s+push/,
    "Las migraciones a Supabase se aplican desde GitHub Actions, no desde una sesión.",
  ],
  [/git\s+push\s+.*(--force|-f\b|--force-with-lease)/, "No se reescribe historia en GitHub."],
  [
    /git\s+push\s+(\S+\s+)?(main|HEAD:main)\b/,
    "Nunca se sube directo a main: abrí un pull request.",
  ],
  [/rm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\.\s*$|\*)/, "Borrado recursivo demasiado amplio."],
  [
    /(cat|less|more|head|tail|type|Get-Content)\s+[^|]*\.env(?!\.example)/,
    "Los archivos .env tienen secretos y no se leen.",
  ],
  [
    /PRODUCCION|prod(uction)?\.supabase|DATABASE_URL_PROD/i,
    "Ninguna sesión de desarrollo toca producción.",
  ],
];

for (const [patron, motivo] of reglas) {
  if (patron.test(comando)) {
    process.stderr.write(`Bloqueado por LCF OS: ${motivo}\n`);
    process.exit(2);
  }
}
process.exit(0);
