import { describe, expect, it } from "vitest";
import { destinoSeguro, esRutaPublica } from "./rutas";

describe("esRutaPublica", () => {
  it("solo el login y la confirmación de correo son públicos", () => {
    expect(esRutaPublica("/login")).toBe(true);
    expect(esRutaPublica("/auth/confirmar")).toBe(true);
    expect(esRutaPublica("/authx")).toBe(false);
    expect(esRutaPublica("/")).toBe(false);
    expect(esRutaPublica("/clientes")).toBe(false);
    expect(esRutaPublica("/loginx")).toBe(false);
  });
});

describe("destinoSeguro", () => {
  it("acepta rutas internas", () => {
    expect(destinoSeguro("/cobros")).toBe("/cobros");
    expect(destinoSeguro("/clientes?buscar=ana")).toBe("/clientes?buscar=ana");
  });
  it("rechaza destinos externos o raros", () => {
    expect(destinoSeguro("https://otro.com")).toBe("/");
    expect(destinoSeguro("//otro.com")).toBe("/");
    expect(destinoSeguro("/\\otro.com")).toBe("/");
    expect(destinoSeguro(undefined)).toBe("/");
    expect(destinoSeguro("/login")).toBe("/");
  });
});
