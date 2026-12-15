import { describe, expect, it } from "vitest";
import {
  diaElegido,
  lesTocaSinPedido,
  moverDia,
  numerosDelDia,
  ordenarParaElDia,
  relativoAHoy,
  resumenRenglones,
  tituloDelDia,
} from "./rules";

describe("fechas de Hoy", () => {
  it("arma el título del día", () => {
    expect(tituloDelDia("2026-12-17")).toBe("Jueves 17 de diciembre");
    expect(tituloDelDia("2027-01-03")).toBe("Domingo 3 de enero");
  });

  it("se mueve entre días cruzando meses y años", () => {
    expect(moverDia("2026-12-31", 1)).toBe("2027-01-01");
    expect(moverDia("2026-12-01", -1)).toBe("2026-11-30");
  });

  it("usa hoy si el parámetro no es una fecha", () => {
    expect(diaElegido(undefined, "2026-12-15")).toBe("2026-12-15");
    expect(diaElegido("cualquier cosa", "2026-12-15")).toBe("2026-12-15");
    expect(diaElegido("2026-12-17", "2026-12-15")).toBe("2026-12-17");
  });

  it("dice hoy, mañana o ayer", () => {
    expect(relativoAHoy("2026-12-15", "2026-12-15")).toBe("Hoy");
    expect(relativoAHoy("2026-12-16", "2026-12-15")).toBe("Mañana");
    expect(relativoAHoy("2026-12-14", "2026-12-15")).toBe("Ayer");
    expect(relativoAHoy("2026-12-20", "2026-12-15")).toBeNull();
  });
});

describe("resumenRenglones", () => {
  const r = (descripcion: string, cantidad: number, unidad = "unidad") => ({
    descripcion,
    cantidad,
    unidad,
  });

  it("muestra cantidad, unidad y producto", () => {
    expect(resumenRenglones([r("Banana", 2.5, "kg"), r("Naranja", 3)])).toBe(
      "2,5 kg Banana · 3 Naranja",
    );
  });

  it("corta y dice cuántos faltan", () => {
    const lista = ["A", "B", "C", "D", "E", "F"].map((n) => r(n, 1));
    expect(resumenRenglones(lista, 4)).toBe("1 A · 1 B · 1 C · 1 D · + 2 más");
  });
});

describe("numerosDelDia", () => {
  it("no cuenta los anulados", () => {
    expect(
      numerosDelDia([
        { estado: "tomado", total: 10_000 },
        { estado: "entregado", total: 25_000 },
        { estado: "anulado", total: 99_000 },
      ]),
    ).toEqual({ pedidos: 2, total: 35_000, entregados: 1, porEntregar: 1 });
  });
});

describe("lesTocaSinPedido", () => {
  const c = (id: string, nombre: string, dias: number[] | null, activo = true) => ({
    id,
    nombre,
    zona: null,
    telefono: null,
    dias_pedido: dias,
    activo,
  });

  it("muestra a quien recibe ese día y todavía no tiene pedido", () => {
    // 17/12/2026 es jueves (4).
    const lista = [
      c("1", "Oti", [4]),
      c("2", "Black Sheep", [2, 4]),
      c("3", "Amanda", [1]),
      c("4", "Inactivo", [4], false),
      c("5", "Sin días", null),
    ];
    const res = lesTocaSinPedido(lista, "2026-12-17", new Set(["2"]));
    expect(res.map((x) => x.nombre)).toEqual(["Oti"]);
  });
});

describe("ordenarParaElDia", () => {
  it("deja lo entregado al final", () => {
    const res = ordenarParaElDia([
      { numero: "P-2", estado: "entregado" as const },
      { numero: "P-3", estado: "tomado" as const },
      { numero: "P-1", estado: "confirmado" as const },
    ]);
    expect(res.map((p) => p.numero)).toEqual(["P-1", "P-3", "P-2"]);
  });
});
