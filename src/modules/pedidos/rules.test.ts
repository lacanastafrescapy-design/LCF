import { describe, expect, it } from "vitest";
import {
  mensajeResultado,
  resultadoDelDia,
  listaDelDia,
  calcularTotales,
  interpretarCantidad,
  mostrarCantidad,
  resumenParaCliente,
  aplicarMargen,
  ganancia,
  siguienteEstado,
} from "./rules";

describe("cantidades", () => {
  it.each([
    ["2,5", 2.5],
    ["3", 3],
    ["0.250", 0.25],
  ])("%s → %s", (t, n) => expect(interpretarCantidad(t)).toBe(n));

  it.each(["0", "-1", "abc", "1,2345", ""])("rechaza %j", (t) =>
    expect(interpretarCantidad(t)).toBeNull(),
  );

  it("muestra con coma", () => {
    expect(mostrarCantidad(2.5)).toBe("2,5");
    expect(mostrarCantidad(3)).toBe("3");
  });
});

describe("calcularTotales", () => {
  it("coincide con la base: redondeo por renglón y envío aparte", () => {
    const t = calcularTotales(
      [
        { cantidad: 2.5, precio_unitario: 15000 },
        { cantidad: 0.333, precio_unitario: 10001 },
      ],
      20000,
    );
    expect(t.subtotales).toEqual([37500, 3330]);
    expect(t.subtotal).toBe(40830);
    expect(t.total).toBe(60830);
  });
});

describe("estados", () => {
  it("avanza tomado → confirmado → entregado", () => {
    expect(siguienteEstado("tomado")).toBe("confirmado");
    expect(siguienteEstado("confirmado")).toBe("entregado");
    expect(siguienteEstado("entregado")).toBeNull();
  });
});

describe("resumenParaCliente", () => {
  it("arma el texto del pedido", () => {
    const texto = resumenParaCliente("Ana Prueba", {
      numero: "PED-000001",
      fecha_entrega: "2026-12-20",
      envio: 20000,
      total: 57500,
      renglones: [{ descripcion: "Tomate", unidad: "kg", cantidad: 2.5, subtotal: 37500 }],
    });
    expect(texto).toContain("¡Hola Ana! 😊 Recibimos tu pedido");
    expect(texto).toContain("📅 Entrega: domingo 20/12");
    expect(texto).toContain("▫️ Tomate · 2,5 kg = *Gs. 37.500*");
    expect(texto).toContain("🚚 Envío: Gs. 20.000");
    expect(texto).toContain("💰 *Total: Gs. 57.500*");
    expect(texto).not.toContain("Datos para transferir");
  });
});

describe("aplicarMargen", () => {
  it("suma el margen y redondea hacia arriba", () => {
    expect(aplicarMargen(10000, 25, 500)).toBe(12500);
    expect(aplicarMargen(10100, 25, 500)).toBe(13000); // 12.625 → 13.000
    expect(aplicarMargen(7300, 20, 100)).toBe(8800); // 8.760 → 8.800
    expect(aplicarMargen(3333, 0, 1)).toBe(3333);
    expect(aplicarMargen(0, 30, 500)).toBe(0);
  });
  it("acepta márgenes con decimales y montos grandes sin perder guaraníes", () => {
    expect(aplicarMargen(1000, 12.5, 1)).toBe(1125);
    expect(aplicarMargen(1_000_000_000, 10, 1000)).toBe(1_100_000_000);
  });
  it("rechaza costos con decimales o negativos", () => {
    expect(() => aplicarMargen(10.5, 10, 1)).toThrow();
    expect(() => aplicarMargen(-1, 10, 1)).toThrow();
  });
});

describe("ganancia", () => {
  it("calcula monto y porcentaje sobre el costo", () => {
    expect(ganancia(12500, 10000)).toEqual({ monto: 2500, porcentaje: 25 });
    expect(ganancia(5000, 0)).toEqual({ monto: 5000, porcentaje: null });
    expect(ganancia(9000, 10000)).toEqual({ monto: -1000, porcentaje: -10 });
  });
});

describe("resumenParaCliente con datos de transferencia", () => {
  it("agrega precio unitario y los datos para transferir", () => {
    const texto = resumenParaCliente(
      "Ana Prueba",
      {
        numero: "PED-000009",
        fecha_entrega: "2026-12-20",
        envio: 0,
        total: 25000,
        renglones: [
          {
            descripcion: "Tomate",
            unidad: "kg",
            cantidad: 2.5,
            precio_unitario: 10000,
            subtotal: 25000,
          },
        ],
      },
      "Banco Ficticio · Cuenta 000",
    );
    expect(texto).toContain("Te pasamos el detalle");
    expect(texto).toContain("▫️ Tomate · 2,5 kg x Gs. 10.000 = *Gs. 25.000*");
    expect(texto).toContain("🏦 *Datos para transferir*\nBanco Ficticio · Cuenta 000");
    expect(texto).toContain("mandanos el comprobante");
  });
});

describe("resumenParaCliente · Grupo Petra", () => {
  it("muestra envío sin costo", () => {
    const texto = resumenParaCliente(
      "Vecina Prueba",
      { numero: "PED-000010", fecha_entrega: "2026-12-21", envio: 0, total: 1000, renglones: [] },
      null,
      { sinCostoEnvio: true },
    );
    expect(texto).toContain("🚚 Envío: *sin costo* 🎁");
  });
});

describe("listaDelDia", () => {
  it("pone los pedidos uno debajo del otro con su total", () => {
    const texto = listaDelDia([
      {
        cliente: "Cliente Prueba Uno",
        envio: 0,
        total: 21000,
        renglones: [
          { descripcion: "Zapallo", unidad: "kg", cantidad: 0.5, subtotal: 9000 },
          { descripcion: "Banana", unidad: "docena", cantidad: 1, subtotal: 12000 },
        ],
      },
      {
        cliente: "Cliente Prueba Dos",
        envio: 10000,
        total: 30000,
        renglones: [{ descripcion: "Tomate", unidad: "kg", cantidad: 1, subtotal: 20000 }],
      },
    ]);
    expect(texto).toBe(
      [
        "Cliente: Cliente Prueba Uno",
        "",
        "* Zapallo 0,5 kg — 9.000",
        "* Banana 1 docena — 12.000",
        "",
        "TOTAL: Gs. 21.000",
        "",
        "Cliente: Cliente Prueba Dos",
        "",
        "* Tomate 1 kg — 20.000",
        "* Envío — 10.000",
        "",
        "TOTAL: Gs. 30.000",
      ].join("\n"),
    );
  });

  it("sin pedidos devuelve texto vacío", () => {
    expect(listaDelDia([])).toBe("");
  });
});

describe("resultadoDelDia", () => {
  const p = (subtotal: number, costo: number, cerrado = true, completo = true, envio = 0) => ({
    subtotal,
    envio,
    costo,
    costo_completo: completo,
    cerrado_en: cerrado ? "2026-12-01T12:00:00Z" : null,
  });

  it("venta menos costo, mitad para cada uno (ejemplo del dueño)", () => {
    const r = resultadoDelDia([p(400000, 320000), p(276500, 220000, true, true, 15000)]);
    expect(r).toMatchObject({
      venta: 676500,
      costo: 540000,
      ganancia: 136500,
      mitad: 68250,
      envios: 15000,
    });
    expect(mensajeResultado("2026-12-01", r)).toBe(
      [
        "RESULTADO PEDIDOS – 1/12",
        "",
        "Venta: Gs. 676.500",
        "Costo: Gs. 540.000",
        "GANANCIA: Gs. 136.500",
        "",
        "136.500 / 2 : 68.250 gs",
      ].join("\n"),
    );
  });

  it("no cuenta pedidos sin cerrar y avisa los que no tienen costo completo", () => {
    const r = resultadoDelDia([p(100000, 80000), p(50000, 0, false), p(30000, 10000, true, false)]);
    expect(r).toMatchObject({
      venta: 130000,
      costo: 90000,
      sinCerrar: 1,
      sinCosto: 1,
      cerrados: 2,
    });
  });
});
