#!/usr/bin/env node
// Hook PostToolUse (Edit|Write): formatea el archivo que se acaba de cambiar.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const entrada = JSON.parse(readFileSync(0, "utf8"));
const archivo = String(entrada?.tool_input?.file_path ?? "");
if (/\.(ts|tsx|js|mjs|json|css|md|yml|yaml)$/.test(archivo) && !archivo.includes("node_modules")) {
  spawnSync("npx", ["prettier", "--write", "--ignore-unknown", archivo], {
    stdio: "ignore",
    shell: process.platform === "win32",
  });
}
process.exit(0);
