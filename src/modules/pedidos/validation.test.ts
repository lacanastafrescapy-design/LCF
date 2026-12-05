import { describe, expect, it } from "vitest";
import { esquemaPedido } from "./validation";

const id = "00000000-0000-4000-8000-000000000001";
const base = {
  cliente_id: id,
  fecha_entrega: "2026-12-20",
  envio: 20000,
  notas: " ",
  renglones: [{ producto_id: id, cantidad: "2,5", precio_unitario: 15000 }],
};

describe("esquemaPedido", () => {
  it("acepta cantidades con coma", () => {
    expect(esquemaPedido.parse(base).renglones[0]!.cantidad).toBe(2.5);
  });

  it("pide al menos un producto y fecha desde el inicio de operaciones", () => {
    expect(esquemaPedido.safeParse({ ...base, renglones: [] }).error?.issues[0]?.message).toMatch(
      /al menos un producto/,
    );
    expect(esquemaPedido.safeParse({ ...base, fecha_entrega: "2026-11-30" }).success).toBe(false);
  });

  it("rechaza precios con decimales", () => {
    const r = esquemaPedido.safeParse({
      ...base,
      renglones: [{ producto_id: id, cantidad: 1, precio_unitario: 10.5 }],
    });
    expect(r.success).toBe(false);
  });
});
