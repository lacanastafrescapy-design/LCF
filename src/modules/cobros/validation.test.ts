import { describe, expect, it } from "vitest";
import { esquemaCobro } from "./validation";

const base = {
  cliente_id: "4f1b0c3e-8a2d-4c5e-9f10-1a2b3c4d5e6f",
  monto: "74.000",
  fecha: "2026-12-07",
  medio: "transferencia",
  referencia: " 123456 ",
  notas: "",
};

describe("esquemaCobro", () => {
  it("interpreta montos en guaraníes y limpia textos", () => {
    const r = esquemaCobro.parse(base);
    expect(r).toMatchObject({ monto: 74000, referencia: "123456", notas: null });
  });

  it("rechaza cero, negativos, decimales y fechas anteriores al inicio", () => {
    for (const monto of ["0", "-1000", "74,5", "abc", ""]) {
      expect(esquemaCobro.safeParse({ ...base, monto }).success).toBe(false);
    }
    expect(esquemaCobro.safeParse({ ...base, fecha: "2026-11-30" }).success).toBe(false);
  });

  it("acepta montos grandes", () => {
    expect(esquemaCobro.parse({ ...base, monto: "Gs. 12.000.000" }).monto).toBe(12000000);
  });
});
