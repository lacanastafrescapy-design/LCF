import { describe, expect, it } from "vitest";
import { clientesParaEscribir, inicioMes, inicioSemana, masVendidos, resumenVentas } from "./rules";

describe("fechas", () => {
  it("la semana empieza el lunes", () => {
    expect(inicioSemana("2026-12-05")).toBe("2026-11-30"); // sábado → lunes
    expect(inicioSemana("2026-12-06")).toBe("2026-11-30"); // domingo → lunes anterior
    expect(inicioSemana("2026-12-07")).toBe("2026-12-07"); // lunes
    expect(inicioMes("2026-12-05")).toBe("2026-12-01");
  });
});

describe("clientesParaEscribir", () => {
  const base = { telefono: null, zona: null, cantidad_pedidos: 1 };
  it("lista a quienes no piden hace más de 7 días, los más antiguos primero", () => {
    const r = clientesParaEscribir(
      [
        { ...base, id: "a", nombre: "A", ultimo_pedido: "2026-12-10" },
        { ...base, id: "b", nombre: "B", ultimo_pedido: "2026-12-01" },
        { ...base, id: "c", nombre: "C", ultimo_pedido: "2026-12-05" },
        { ...base, id: "d", nombre: "D", ultimo_pedido: null, cantidad_pedidos: 0 },
      ],
      "2026-12-12",
    );
    expect(r.map((c) => [c.id, c.dias])).toEqual([
      ["b", 11],
      ["c", 7],
    ]);
  });
});

describe("resumenVentas y masVendidos", () => {
  it("suma, cuenta y promedia", () => {
    const r = resumenVentas(
      [
        { fecha_entrega: "2026-12-01", total: 100000 },
        { fecha_entrega: "2026-12-05", total: 50001 },
      ],
      "2026-12-02",
    );
    expect(r).toEqual({ total: 50001, cantidad: 1, promedio: 50001 });
  });

  it("ordena productos por monto", () => {
    expect(
      masVendidos([
        { descripcion: "Tomate", subtotal: 1000 },
        { descripcion: "Papa", subtotal: 3000 },
        { descripcion: "Tomate", subtotal: 2500 },
      ]),
    ).toEqual([
      { descripcion: "Tomate", total: 3500 },
      { descripcion: "Papa", total: 3000 },
    ]);
  });
});
