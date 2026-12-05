#!/usr/bin/env node
// Hook PreToolUse (Edit|Write): protege secretos y migraciones ya publicadas.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const entrada = JSON.parse(readFileSync(0, "utf8"));
const archivo = String(entrada?.tool_input?.file_path ?? "");
const relativo = path.relative(process.cwd(), archivo).split(path.sep).join("/");

function bloquear(motivo) {
  process.stderr.write(`Bloqueado por LCF OS: ${motivo}\n`);
  process.exit(2);
}

if (/(^|\/)\.env(\.|$)/.test(relativo) && !relativo.endsWith(".env.example")) {
  bloquear("los archivos .env tienen secretos y no los edita Claude Code.");
}

if (/^supabase\/migrations\/.+\.sql$/.test(relativo)) {
  try {
    execFileSync("git", ["cat-file", "-e", `origin/main:${relativo}`], { stdio: "ignore" });
    bloquear(`${relativo} ya está en main. No se edita una migración publicada: creá una nueva.`);
  } catch {
    // La migración todavía no está en main: se puede editar.
  }
}
process.exit(0);
