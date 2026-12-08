import { describe, expect, it } from "vitest";
import { claveFija, empresasDelDia } from "./fijos";

const empresa = (
  nombre: string,
  dias: number[],
  presupuesto: number | null = 150000,
  activo = true,
) => ({
  id: nombre,
  nombre,
  dias_pedido: dias,
  presupuesto_fijo: presupuesto,
  activo,
});

describe("empresas del día", () => {
  const clientes = [
    empresa("MIPAC", [1, 3]),
    empresa("Otra", [5]),
    empresa("Sin presupuesto", [1], null),
    empresa("Baja", [1], 100000, false),
    empresa("Alfa", [1]),
  ];

  it("toma las activas con presupuesto que reciben ese día, por nombre", () => {
    // 07/12/2026 es lunes.
    expect(empresasDelDia(clientes, "2026-12-07").map((c) => c.nombre)).toEqual(["Alfa", "MIPAC"]);
    expect(empresasDelDia(clientes, "2026-12-09").map((c) => c.nombre)).toEqual(["MIPAC"]);
    expect(empresasDelDia(clientes, "2026-12-08")).toEqual([]);
  });
});

describe("clave fija", () => {
  it("es un UUID estable por cliente y fecha", async () => {
    const a = await claveFija("c1", "2026-12-07");
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await claveFija("c1", "2026-12-07")).toBe(a);
    expect(await claveFija("c1", "2026-12-09")).not.toBe(a);
    expect(await claveFija("c2", "2026-12-07")).not.toBe(a);
  });
});
