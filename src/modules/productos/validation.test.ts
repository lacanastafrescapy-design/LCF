import { describe, expect, it } from "vitest";
import { esquemaProducto } from "./validation";

const base = {
  nombre: " Tomate ",
  categoria: "verduras",
  unidad: "kg",
  precio: "15.000",
  notas: "",
};

describe("esquemaProducto", () => {
  it("interpreta el precio con puntos", () => {
    expect(esquemaProducto.parse(base)).toMatchObject({
      nombre: "Tomate",
      precio: 15000,
      notas: null,
    });
  });

  it("rechaza precios con coma o negativos", () => {
    expect(esquemaProducto.safeParse({ ...base, precio: "15,5" }).success).toBe(false);
    expect(esquemaProducto.safeParse({ ...base, precio: "-100" }).success).toBe(false);
    expect(esquemaProducto.safeParse({ ...base, precio: "" }).success).toBe(false);
  });
});
