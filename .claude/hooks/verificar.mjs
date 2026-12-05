#!/usr/bin/env node
// Hook Stop: antes de dar una tarea por terminada, verifica tipos y pruebas unitarias
// si hay cambios en el código. Si fallan, Claude Code sigue corrigiendo.
import { readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";

const entrada = JSON.parse(readFileSync(0, "utf8") || "{}");
if (entrada.stop_hook_active) process.exit(0); // evita ciclos infinitos

let cambios = "";
try {
  cambios = execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" });
} catch {
  process.exit(0);
}
if (!/\.(ts|tsx)$/m.test(cambios)) process.exit(0);

const win = process.platform === "win32";
for (const script of ["typecheck", "test"]) {
  const r = spawnSync("npm", ["run", "--silent", script], { encoding: "utf8", shell: win });
  if (r.status !== 0) {
    process.stderr.write(
      `npm run ${script} falló. Corregilo antes de terminar:\n${(r.stdout + r.stderr).slice(-3000)}\n`,
    );
    process.exit(2);
  }
}
process.exit(0);
