import { describe, expect, it } from "vitest";
import { esquemaCliente } from "./validation";

const base = {
  nombre: "  Cliente de Prueba ",
  tipo: "particular",
  telefono: "0981 000 000",
  documento: "",
  razon_social: "",
  requiere_factura: false,
  direccion: "",
  zona: "",
  ubicacion_url: "",
  notas: "",
};

describe("esquemaCliente", () => {
  it("limpia y normaliza", () => {
    const r = esquemaCliente.parse(base);
    expect(r).toMatchObject({
      nombre: "Cliente de Prueba",
      telefono: "595981000000",
      documento: null,
    });
  });

  it("pide documento si requiere factura", () => {
    const r = esquemaCliente.safeParse({ ...base, requiere_factura: true });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/RUC o CI/);
  });

  it("rechaza celular inválido", () => {
    const r = esquemaCliente.safeParse({ ...base, telefono: "12" });
    expect(r.error?.issues[0]?.message).toMatch(/celular/);
  });
});
