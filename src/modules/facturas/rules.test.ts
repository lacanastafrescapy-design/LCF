import { describe, expect, it } from "vitest";
import {
  CONCEPTO_SIN_DETALLE,
  digitoVerificadorRuc,
  itemsFactura,
  nombreArchivoFactura,
  normalizarNumeroFactura,
  separarRuc,
  totalItems,
} from "./rules";

describe("normalizarNumeroFactura", () => {
  it("completa con ceros", () => {
    expect(normalizarNumeroFactura("1-1-123")).toBe("001-001-0000123");
    expect(normalizarNumeroFactura(" 001-001-0000123 ")).toBe("001-001-0000123");
    expect(normalizarNumeroFactura("0010010000123")).toBe("001-001-0000123");
  });
  it("rechaza lo que no es un número de factura", () => {
    for (const t of ["123", "1-1", "a-b-c", "1-1-12345678", "1-1-0", ""]) {
      expect(normalizarNumeroFactura(t)).toBeNull();
    }
  });
});

describe("nombreArchivoFactura", () => {
  it("DD.MM + nombre a quien se emitió, como los guarda el dueño", () => {
    expect(nombreArchivoFactura("2026-12-07", "Cliente  Prueba / sa")).toBe(
      "07.12 CLIENTE PRUEBA SA.pdf",
    );
  });
});

describe("RUC", () => {
  it("calcula el dígito verificador", () => {
    expect(digitoVerificadorRuc("1234567")).toBe(9);
    expect(digitoVerificadorRuc("80000005")).toBe(6);
    expect(separarRuc("80000005-1")).toBeNull();
  });
  it("separa y completa el dígito", () => {
    const r = separarRuc(" 1.234.567 ");
    expect(r).toEqual({ ruc: "1234567", dv: "9" });
    expect(r && separarRuc(`1234567-${r.dv}`)).toEqual(r);
    expect(separarRuc("abc")).toBeNull();
    expect(separarRuc(null)).toBeNull();
  });
});

describe("itemsFactura", () => {
  const pedido = {
    total: 65000,
    envio: 20000,
    renglones: [{ descripcion: "Lechuga", unidad: "mazo", cantidad: 10, precio_unitario: 4500 }],
  };
  it("detallada: productos al 5 % y delivery al 10 %", () => {
    const items = itemsFactura(pedido, true);
    expect(items).toEqual([
      { descripcion: "Lechuga (mazo)", cantidad: 10, precio: 4500, iva: 5 },
      { descripcion: "Delivery", cantidad: 1, precio: 20000, iva: 10 },
    ]);
    expect(totalItems(items)).toBe(65000);
  });
  it("sin detalle: una línea por el total al 5 %", () => {
    expect(itemsFactura(pedido, false)).toEqual([
      { descripcion: CONCEPTO_SIN_DETALLE, cantidad: 1, precio: 65000, iva: 5 },
    ]);
  });
});
