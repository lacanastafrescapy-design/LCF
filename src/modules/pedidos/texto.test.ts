import { describe, expect, it } from "vitest";
import { buscarCliente, leerPedido } from "./texto";

const catalogo = [
  { id: "zap", nombre: "Zapallo", unidad: "kg" },
  { id: "zan", nombre: "Zanahoria", unidad: "unidad" },
  { id: "pap", nombre: "Papa", unidad: "kg" },
  { id: "pin", nombre: "Piña", unidad: "unidad" },
  { id: "ban", nombre: "Banana", unidad: "docena" },
  { id: "nar", nombre: "Naranja", unidad: "unidad" },
  { id: "que", nombre: "Queso Paraguay", unidad: "kg" },
  { id: "lec", nombre: "Lechuga", unidad: "mazo" },
  { id: "ceb", nombre: "Cebolla", unidad: "kg" },
  { id: "cebb", nombre: "Cebolla blanca", unidad: "kg" },
  { id: "man", nombre: "Mandioca pelada", unidad: "kg" },
  { id: "hue", nombre: "Huevo", unidad: "plancha" },
  { id: "tom", nombre: "Tomate", unidad: "kg" },
  { id: "lim", nombre: "Limón", unidad: "kg" },
];

const leidos = (texto: string) =>
  leerPedido(texto, catalogo).renglones.map((r) => [r.producto.id, r.cantidad, r.dudoso]);

describe("leerPedido", () => {
  it("toma el cliente del encabezado numerado y de 'Cliente:'", () => {
    expect(leerPedido("Pedido 01 Cliente Prueba\n3 zanahorias", catalogo).cliente).toBe(
      "Cliente Prueba",
    );
    expect(leerPedido("Pedidl 06 Otra Prueba", catalogo).cliente).toBe("Otra Prueba");
    expect(leerPedido("Cliente: Tercera Prueba", catalogo).cliente).toBe("Tercera Prueba");
  });

  it("quita la marca de hora de WhatsApp", () => {
    const r = leerPedido("[17:18, 30/11/2026] Vendedor Prueba: Pedido 01 Cliente Prueba", catalogo);
    expect(r.cliente).toBe("Cliente Prueba");
  });

  it("lee cantidades al principio, al final y pegadas", () => {
    expect(leidos("- 3 zanahorias\n- 6 papas\n3k mandioca pelada\nLechuga 2 mazo")).toEqual([
      ["zan", 3, false],
      ["pap", 6, false],
      ["man", 3, false],
      ["lec", 2, false],
    ]);
  });

  it("entiende mitades y fracciones", () => {
    expect(leidos("1/2 cebolla blanca\nzapallo pero una mitad nomás 🤣\nTomate ½")).toEqual([
      ["cebb", 0.5, false],
      ["zap", 0.5, false],
      ["tom", 0.5, false],
    ]);
  });

  it("prefiere el producto más específico", () => {
    expect(leidos("1 kilo cebolla blanca\n1 kg cebolla")).toEqual([
      ["cebb", 1, false],
      ["ceb", 1, false],
    ]);
  });

  it("convierte unidades sueltas a docenas y docenas a unidades, marcándolo", () => {
    expect(leidos("Banana 12 unid\n6 banana\n1 docena naranja\nbanana 1 docena")).toEqual([
      ["ban", 1, true],
      ["ban", 0.5, true],
      ["nar", 12, true],
      ["ban", 1, false],
    ]);
  });

  it("sin cantidad es 1; plural y abreviaturas", () => {
    expect(leidos("1 piña\n1 pl de huevo\n2 planchas de huevo\nlimones 1 kg")).toEqual([
      ["pin", 1, false],
      ["hue", 1, false],
      ["hue", 2, false],
      ["lim", 1, false],
    ]);
  });

  it("marca como dudoso lo que coincide en parte", () => {
    expect(leidos("Queso 1/2")).toEqual([["que", 0.5, true]]);
  });

  it("copia como producto nuevo lo que no está en el catálogo y saltea el total", () => {
    const r = leerPedido("2 berenjenas\nTOTAL: Gs. 74.000\n3 zanahorias", catalogo);
    expect(r.nuevos).toEqual([
      { nombre: "Berenjenas", cantidad: 2, unidad: "unidad", linea: "2 berenjenas" },
    ]);
    expect(r.sinReconocer).toEqual([]);
    expect(r.renglones).toHaveLength(1);
  });

  it("arma el nombre nuevo con lo escrito, sin cantidad ni unidad", () => {
    const r = leerPedido("1,5 kg Ñame morado\nqueso de cabra 2\nmaracuyá (?)\n7", []);
    expect(r.nuevos.map((n) => [n.nombre, n.cantidad, n.unidad])).toEqual([
      ["Ñame morado", 1.5, "kg"],
      ["Queso de cabra", 2, "unidad"],
      ["Maracuyá", 1, "unidad"],
    ]);
    expect(r.sinReconocer).toEqual(["7"]);
  });
});

describe("buscarCliente", () => {
  const clientes = [
    { id: "1", nombre: "Ana Prueba" },
    { id: "2", nombre: "Ana Ejemplo" },
    { id: "3", nombre: "Beto Prueba Final" },
  ];
  it("elige el que comparte más palabras", () => {
    expect(buscarCliente("Beto Prueba", clientes)?.id).toBe("3");
    expect(buscarCliente("Ana Ejemplo", clientes)?.id).toBe("2");
  });
  it("no elige si empata o no hay", () => {
    expect(buscarCliente("Ana", clientes)).toBeNull();
    expect(buscarCliente("Carla", clientes)).toBeNull();
  });
});
