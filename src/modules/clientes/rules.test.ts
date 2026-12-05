import { describe, expect, it } from "vitest";
import {
  enlaceWhatsApp,
  mensajeSaludo,
  mostrarTelefono,
  normalizarDocumento,
  normalizarTelefono,
} from "./rules";

describe("normalizarTelefono", () => {
  it.each([
    ["0981 123 456", "595981123456"],
    ["981123456", "595981123456"],
    ["+595 981 123-456", "595981123456"],
    ["595981123456", "595981123456"],
    ["(021) 123 456", "59521123456"],
  ])("%s → %s", (entrada, salida) => {
    expect(normalizarTelefono(entrada)).toBe(salida);
  });

  it.each(["", "123", "abc", "0981 12"])("rechaza %j", (entrada) => {
    expect(normalizarTelefono(entrada)).toBeNull();
  });
});

describe("mostrarTelefono", () => {
  it("lo muestra como se escribe en Paraguay", () => {
    expect(mostrarTelefono("595981123456")).toBe("0981 123 456");
  });
});

describe("enlaceWhatsApp", () => {
  it("arma el enlace con el mensaje codificado", () => {
    expect(enlaceWhatsApp("595981123456", "Hola Ana!")).toBe(
      "https://wa.me/595981123456?text=Hola%20Ana!",
    );
    expect(enlaceWhatsApp("595981123456")).toBe("https://wa.me/595981123456");
  });

  it("saluda con el primer nombre", () => {
    expect(mensajeSaludo("  Ana María Prueba ")).toMatch(/^Hola Ana!/);
  });
});

describe("normalizarDocumento", () => {
  it.each([
    ["1.234.567", "1234567"],
    ["80012345-6", "80012345-6"],
  ])("%s → %s", (entrada, salida) => {
    expect(normalizarDocumento(entrada)).toBe(salida);
  });

  it("rechaza letras", () => {
    expect(normalizarDocumento("ABC123")).toBeNull();
  });
});
