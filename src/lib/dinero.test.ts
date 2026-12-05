import { describe, expect, it } from "vitest";
import { formatearGs, interpretarGs, subtotalRenglon, sumarGs } from "./dinero";

describe("formatearGs", () => {
  it("usa punto como separador de miles", () => {
    expect(formatearGs(1234567)).toBe("Gs. 1.234.567");
    expect(formatearGs(0)).toBe("Gs. 0");
    expect(formatearGs(-5000)).toBe("-Gs. 5.000");
  });
  it("rechaza montos con decimales", () => {
    expect(() => formatearGs(10.5)).toThrow();
  });
});

describe("interpretarGs", () => {
  it("acepta lo que escribe una persona", () => {
    expect(interpretarGs("1.234.567")).toBe(1234567);
    expect(interpretarGs("Gs. 25.000")).toBe(25000);
    expect(interpretarGs(" 8000 ")).toBe(8000);
  });
  it("rechaza texto que no es un monto entero", () => {
    expect(interpretarGs("12,5")).toBeNull();
    expect(interpretarGs("abc")).toBeNull();
    expect(interpretarGs("")).toBeNull();
  });
});

describe("sumarGs", () => {
  it("suma montos enteros", () => {
    expect(sumarGs([1000, 2500, 3500])).toBe(7000);
    expect(sumarGs([])).toBe(0);
  });
  it("rechaza montos con decimales", () => {
    expect(() => sumarGs([1000, 0.5])).toThrow();
  });
});

describe("subtotalRenglon", () => {
  it("multiplica cantidad por precio y redondea al guaraní", () => {
    expect(subtotalRenglon(2, 8000)).toBe(16000);
    expect(subtotalRenglon(1.25, 9000)).toBe(11250);
    expect(subtotalRenglon(0.333, 10001)).toBe(3330);
  });
  it("evita errores de coma flotante", () => {
    expect(subtotalRenglon(0.1, 3)).toBe(0);
    expect(subtotalRenglon(1.005, 1000)).toBe(1005);
  });
  it("rechaza cantidades negativas", () => {
    expect(() => subtotalRenglon(-1, 1000)).toThrow();
  });
});
