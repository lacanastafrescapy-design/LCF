import { describe, expect, it } from "vitest";
import {
  calcularTotales,
  interpretarCantidad,
  mostrarCantidad,
  resumenParaCliente,
  siguienteEstado,
} from "./rules";

describe("cantidades", () => {
  it.each([
    ["2,5", 2.5],
    ["3", 3],
    ["0.250", 0.25],
  ])("%s → %s", (t, n) => expect(interpretarCantidad(t)).toBe(n));

  it.each(["0", "-1", "abc", "1,2345", ""])("rechaza %j", (t) =>
    expect(interpretarCantidad(t)).toBeNull(),
  );

  it("muestra con coma", () => {
    expect(mostrarCantidad(2.5)).toBe("2,5");
    expect(mostrarCantidad(3)).toBe("3");
  });
});

describe("calcularTotales", () => {
  it("coincide con la base: redondeo por renglón y envío aparte", () => {
    const t = calcularTotales(
      [
        { cantidad: 2.5, precio_unitario: 15000 },
        { cantidad: 0.333, precio_unitario: 10001 },
      ],
      20000,
    );
    expect(t.subtotales).toEqual([37500, 3330]);
    expect(t.subtotal).toBe(40830);
    expect(t.total).toBe(60830);
  });
});

describe("estados", () => {
  it("avanza tomado → confirmado → entregado", () => {
    expect(siguienteEstado("tomado")).toBe("confirmado");
    expect(siguienteEstado("confirmado")).toBe("entregado");
    expect(siguienteEstado("entregado")).toBeNull();
  });
});

describe("resumenParaCliente", () => {
  it("arma el texto del pedido", () => {
    const texto = resumenParaCliente("Ana Prueba", {
      numero: "PED-000001",
      fecha_entrega: "2026-12-20",
      envio: 20000,
      total: 57500,
      renglones: [{ descripcion: "Tomate", unidad: "kg", cantidad: 2.5, subtotal: 37500 }],
    });
    expect(texto).toContain("Hola Ana!");
    expect(texto).toContain("Entrega: 20/12/2026");
    expect(texto).toContain("• 2,5 kg Tomate: Gs. 37.500");
    expect(texto).toContain("Envío: Gs. 20.000");
    expect(texto).toContain("Total: Gs. 57.500");
  });
});
