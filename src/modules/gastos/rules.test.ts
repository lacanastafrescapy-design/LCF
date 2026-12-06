import { describe, expect, it } from "vitest";
import { deudaProveedores, resumenEgresos } from "./rules";

describe("resumenEgresos", () => {
  it("suma por categoría y solo lo operativo resta del resultado", () => {
    const r = resumenEgresos(
      [
        { categoria: "combustible", monto: 50000, estado: "vigente", fecha: "2026-12-05" },
        { categoria: "combustible", monto: 30000, estado: "anulado", fecha: "2026-12-05" },
        { categoria: "proveedor", monto: 540000, estado: "vigente", fecha: "2026-12-05" },
        { categoria: "retiro_socio", monto: 100000, estado: "vigente", fecha: "2026-12-05" },
        { categoria: "envases", monto: 15000, estado: "vigente", fecha: "2026-12-06" },
        { categoria: "otros", monto: 9000, estado: "vigente", fecha: "2026-11-30" },
      ],
      "2026-12-01",
    );
    expect(r.porCategoria.combustible).toBe(50000);
    expect(r.porCategoria.proveedor).toBe(540000);
    expect(r.porCategoria.otros).toBe(0);
    expect(r.operativos).toBe(65000);
  });
});

describe("deudaProveedores", () => {
  it("costo menos pagado; negativo es adelanto", () => {
    expect(deudaProveedores(540000, 500000)).toBe(40000);
    expect(deudaProveedores(0, 10000)).toBe(-10000);
  });
});
