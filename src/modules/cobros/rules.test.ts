import { describe, expect, it } from "vitest";
import { mensajeRecordatorio, situacionCobro, textoSituacion } from "./rules";

describe("situacionCobro", () => {
  it("al día, a favor o para cobrar", () => {
    expect(situacionCobro(0, 0, null)).toEqual({ tipo: "al_dia" });
    expect(situacionCobro(-2000, 0, null)).toEqual({ tipo: "a_favor", monto: 2000 });
    expect(situacionCobro(74000, 1, null)).toEqual({ tipo: "cobrar", monto: 74000 });
  });

  it("empresas con ciclo: se cobra al completar las entregas", () => {
    expect(situacionCobro(450000, 3, 8)).toEqual({
      tipo: "en_ciclo",
      monto: 450000,
      entregas: 3,
      ciclo: 8,
    });
    expect(situacionCobro(1200000, 8, 8)).toEqual({ tipo: "cobrar", monto: 1200000 });
    expect(situacionCobro(1350000, 9, 8).tipo).toBe("cobrar");
    expect(situacionCobro(1000, 1, 1).tipo).toBe("cobrar");
  });

  it("texto para la lista", () => {
    expect(textoSituacion(situacionCobro(450000, 3, 8))).toBe("3 de 8 entregas · Gs. 450.000");
    expect(textoSituacion(situacionCobro(-5000, 0, null))).toBe("A favor: Gs. 5.000");
  });
});

describe("mensajeRecordatorio", () => {
  it("lista los pedidos pendientes, el total y los datos de transferencia", () => {
    const m = mensajeRecordatorio(
      "Cliente Prueba",
      94000,
      [
        { numero: "PED-000001", fecha_entrega: "2026-12-07", pendiente: 20000 },
        { numero: "PED-000002", fecha_entrega: "2026-12-09", pendiente: 74000 },
      ],
      "Banco Prueba · Cuenta 123",
    );
    expect(m).toContain("¡Hola Cliente!");
    expect(m).toContain("▫️ Pedido PED-000001 (07/12/2026): Gs. 20.000");
    expect(m).toContain("*Total pendiente: Gs. 94.000*");
    expect(m).toContain("Banco Prueba · Cuenta 123");
  });

  it("sin datos de transferencia no deja el título vacío", () => {
    expect(mensajeRecordatorio("Ana", 1000, [], null)).not.toContain("Datos para transferir");
  });
});
