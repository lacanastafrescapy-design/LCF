import { describe, expect, it } from "vitest";
import { nombreArchivoFactura, normalizarNumeroFactura } from "./rules";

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
  it("fecha del pedido + nombre del cliente", () => {
    expect(nombreArchivoFactura("2026-12-07", "Cliente  Prueba / SA")).toBe(
      "07-12-2026 Cliente Prueba SA.pdf",
    );
  });
});
