import { describe, expect, it } from "vitest";
import { agruparPorCategoria, variacionPorcentual } from "./rules";

describe("variacionPorcentual", () => {
  it("calcula la suba o baja", () => {
    expect(variacionPorcentual(8000, 8500)).toBe(6);
    expect(variacionPorcentual(10000, 9000)).toBe(-10);
    expect(variacionPorcentual(0, 5000)).toBeNull();
  });
});

describe("agruparPorCategoria", () => {
  it("respeta el orden del catálogo y omite vacías", () => {
    const grupos = agruparPorCategoria([
      { categoria: "verduras" as const, n: 1 },
      { categoria: "frutas" as const, n: 2 },
    ]);
    expect(grupos.map((g) => g.categoria)).toEqual(["frutas", "verduras"]);
  });
});
