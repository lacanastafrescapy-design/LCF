import { describe, expect, it } from "vitest";
import { leerArchivoImportacion, leerVistaPrevia } from "./rules";

const minimo = {
  version: 1,
  clientes: [{ clave: "a", nombre: "Cliente Ficticio", tipo: "particular" }],
  productos: [{ clave: "p", nombre: "Papa", unidad: "kg", categoria: "verduras", precio: 6000 }],
  pedidos: [
    {
      clave: "2026-12-02|a",
      cliente: "a",
      fecha_entrega: "2026-12-02",
      estado: "entregado",
      cerrado: true,
      renglones: [{ producto: "p", cantidad: 1.5, precio_unitario: 6000 }],
    },
  ],
};

describe("leerArchivoImportacion", () => {
  it("acepta el archivo y completa las listas que faltan", () => {
    const r = leerArchivoImportacion(JSON.stringify(minimo));
    expect("datos" in r && r.datos.cobros).toEqual([]);
    expect("datos" in r && r.datos.clientes[0]!.activo).toBe(true);
  });

  it("rechaza lo que no es JSON", () => {
    expect(leerArchivoImportacion("hola")).toHaveProperty("error");
  });

  it("rechaza un teléfono mal escrito", () => {
    const malo = {
      ...minimo,
      clientes: [{ ...minimo.clientes[0], telefono: "0981 123" }],
    };
    const r = leerArchivoImportacion(JSON.stringify(malo));
    expect("error" in r && r.error).toMatch(/clientes 0/);
  });
});

describe("leerVistaPrevia", () => {
  it("saca los números del mensaje de la base", () => {
    expect(leerVistaPrevia('VISTA_PREVIA {"clientes_nuevos": 3}')).toEqual({ clientes_nuevos: 3 });
    expect(leerVistaPrevia("otro error")).toBeNull();
  });
});
