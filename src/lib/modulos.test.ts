import { describe, expect, it } from "vitest";
import { MODULOS, buscarModulo } from "./modulos";

describe("MODULOS", () => {
  it("tiene los 12 módulos con rutas únicas", () => {
    expect(MODULOS).toHaveLength(12);
    expect(new Set(MODULOS.map((m) => m.ruta)).size).toBe(12);
  });
  it("busca por ruta", () => {
    expect(buscarModulo("cobros")?.nombre).toBe("Cobros");
    expect(buscarModulo("no-existe")).toBeUndefined();
  });
});
