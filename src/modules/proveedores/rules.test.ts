import { describe, expect, it } from "vitest";
import {
  consolidar,
  diaSemana,
  mensajeProveedor,
  minutosParaCorte,
  porCliente,
  proximaFechaReparto,
} from "./rules";

const LMMV = [1, 2, 3, 5];

describe("fechas de reparto", () => {
  it("día de la semana ISO", () => {
    expect(diaSemana("2026-12-07")).toBe(1); // lunes
    expect(diaSemana("2026-12-06")).toBe(7); // domingo
  });
  it("antes del corte: mañana si es día de reparto", () => {
    expect(proximaFechaReparto("2026-12-06", "15:00", "20:00", LMMV)).toBe("2026-12-07");
  });
  it("después del corte: pasado mañana o el siguiente día de reparto", () => {
    expect(proximaFechaReparto("2026-12-06", "20:30", "20:00", LMMV)).toBe("2026-12-08");
    // Miércoles 09 después del corte → viernes 11 (el jueves no se reparte).
    expect(proximaFechaReparto("2026-12-09", "21:00", "20:00", LMMV)).toBe("2026-12-11");
    // Jueves 10 antes del corte → viernes 11.
    expect(proximaFechaReparto("2026-12-10", "10:00", "20:00", LMMV)).toBe("2026-12-11");
    // Viernes 11 antes del corte → lunes 14.
    expect(proximaFechaReparto("2026-12-11", "10:00", "20:00", LMMV)).toBe("2026-12-14");
  });
  it("minutos para el corte", () => {
    expect(minutosParaCorte("18:30", "20:00")).toBe(90);
    expect(minutosParaCorte("20:15", "20:00")).toBe(-15);
  });
});

const renglones = [
  { cliente: "Ana Prueba", descripcion: "Tomate", unidad: "kg", cantidad: 2.5 },
  { cliente: "Beto Prueba", descripcion: "Tomate", unidad: "kg", cantidad: 0.1 },
  { cliente: "Beto Prueba", descripcion: "Lechuga", unidad: "unidad", cantidad: 3 },
];

describe("consolidar", () => {
  it("suma por producto sin errores de decimales", () => {
    expect(consolidar(renglones)).toEqual([
      { descripcion: "Lechuga", unidad: "unidad", cantidad: 3 },
      { descripcion: "Tomate", unidad: "kg", cantidad: 2.6 },
    ]);
  });
  it("agrupa por cliente", () => {
    expect(porCliente(renglones).map((c) => [c.cliente, c.lista.length])).toEqual([
      ["Ana Prueba", 1],
      ["Beto Prueba", 2],
    ]);
  });
  it("arma el mensaje para el proveedor", () => {
    const m = mensajeProveedor("Juan Prueba", "2026-12-07", renglones);
    expect(m).toContain("¡Hola Juan!");
    expect(m).toContain("📅 Para el lunes 07/12");
    expect(m).toContain("▫️ Tomate: *2,6 kg*");
    expect(m).toContain("👤 *Beto Prueba*\n   • Tomate 0,1 kg\n   • Lechuga 3 unidad");
  });
});
