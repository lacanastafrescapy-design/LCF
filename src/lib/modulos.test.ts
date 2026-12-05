import { describe, expect, it } from "vitest";
import { MODULOS, MODULOS_MAS, MODULOS_PRINCIPALES, buscarModulo, moduloDeRuta } from "./modulos";

describe("MODULOS", () => {
  it("tiene los 13 módulos sin rutas repetidas", () => {
    expect(MODULOS).toHaveLength(13);
    expect(new Set(MODULOS.map((m) => m.ruta)).size).toBe(13);
  });

  it("deja a la vista solo lo de uso diario y el resto en Más", () => {
    expect(MODULOS_PRINCIPALES.map((m) => m.ruta)).toEqual(["pedidos", "clientes", "cobros"]);
    expect(MODULOS_PRINCIPALES.length + MODULOS_MAS.length).toBe(13);
  });

  it("los nombres cortos entran en la barra del celular", () => {
    for (const m of MODULOS) expect(m.corto.length).toBeLessThanOrEqual(10);
  });

  it("busca por ruta", () => {
    expect(buscarModulo("cobros")?.nombre).toBe("Cobros");
    expect(buscarModulo("no-existe")).toBeUndefined();
  });

  it("reconoce el módulo activo", () => {
    expect(moduloDeRuta("/cobros")).toBe("cobros");
    expect(moduloDeRuta("/cobros/123")).toBe("cobros");
    expect(moduloDeRuta("/")).toBeUndefined();
    expect(moduloDeRuta("/otra")).toBeUndefined();
  });
});
