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
  dias_pedido: [] as number[],
  presupuesto_fijo: "",
  entregas_por_ciclo: "",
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

describe("días y presupuesto fijo", () => {
  it("ordena días sin repetir y lee el presupuesto en guaraníes", () => {
    const r = esquemaCliente.parse({
      ...base,
      dias_pedido: [3, 1, 3],
      presupuesto_fijo: "1.200.000",
    });
    expect(r.dias_pedido).toEqual([1, 3]);
    expect(r.presupuesto_fijo).toBe(1200000);
  });
  it("rechaza días fuera de rango y presupuestos inválidos", () => {
    expect(esquemaCliente.safeParse({ ...base, dias_pedido: [8] }).success).toBe(false);
    expect(esquemaCliente.safeParse({ ...base, presupuesto_fijo: "0" }).success).toBe(false);
    expect(esquemaCliente.safeParse({ ...base, presupuesto_fijo: "abc" }).success).toBe(false);
  });
});
