import { describe, expect, it } from "vitest";
import { esquemaEgreso } from "./validation";

const base = {
  categoria: "combustible",
  proveedor_id: "",
  monto: "50.000",
  fecha: "2026-12-05",
  medio: "efectivo",
  descripcion: "",
};

describe("esquemaEgreso", () => {
  it("interpreta el monto y limpia el proveedor si no es pago a proveedor", () => {
    const r = esquemaEgreso.parse({ ...base, proveedor_id: "x" });
    expect(r).toMatchObject({ monto: 50000, proveedor_id: null, descripcion: null });
  });
  it("pide proveedor en pagos y descripción en otros", () => {
    expect(esquemaEgreso.safeParse({ ...base, categoria: "proveedor" }).success).toBe(false);
    expect(esquemaEgreso.safeParse({ ...base, categoria: "otros" }).success).toBe(false);
    expect(
      esquemaEgreso.safeParse({ ...base, categoria: "otros", descripcion: "Candado" }).success,
    ).toBe(true);
  });
  it("rechaza montos inválidos y fechas viejas", () => {
    expect(esquemaEgreso.safeParse({ ...base, monto: "0" }).success).toBe(false);
    expect(esquemaEgreso.safeParse({ ...base, fecha: "2026-11-01" }).success).toBe(false);
  });
});
