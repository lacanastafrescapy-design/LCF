import { describe, expect, it } from "vitest";
import { esFechaISO, esFechaOperacionValida, formatearFecha, hoyEnParaguay } from "./fechas";

describe("hoyEnParaguay", () => {
  it("usa la hora de Asunción, no UTC", () => {
    // 02:00 UTC del 2 de diciembre son las 23:00 del 1 de diciembre en Paraguay (UTC-3).
    expect(hoyEnParaguay(new Date("2026-12-02T02:00:00Z"))).toBe("2026-12-01");
  });
});

describe("esFechaISO", () => {
  it("acepta fechas reales", () => {
    expect(esFechaISO("2026-12-01")).toBe(true);
    expect(esFechaISO("2028-02-29")).toBe(true);
  });
  it("rechaza fechas inexistentes o mal escritas", () => {
    expect(esFechaISO("2026-02-30")).toBe(false);
    expect(esFechaISO("01/12/2026")).toBe(false);
  });
});

describe("esFechaOperacionValida", () => {
  it("no acepta operaciones anteriores al 01/12/2026", () => {
    expect(esFechaOperacionValida("2026-11-30")).toBe(false);
    expect(esFechaOperacionValida("2026-12-01")).toBe(true);
    expect(esFechaOperacionValida("2027-01-15")).toBe(true);
  });
});

describe("formatearFecha", () => {
  it("muestra DD/MM/AAAA", () => {
    expect(formatearFecha("2026-12-01")).toBe("01/12/2026");
  });
});

describe("formatearFechaConDia", () => {
  it("agrega el día de la semana", async () => {
    const { formatearFechaConDia } = await import("./fechas");
    expect(formatearFechaConDia("2026-12-07")).toBe("lunes 07/12");
    expect(formatearFechaConDia("2026-12-20")).toBe("domingo 20/12");
  });
});

describe("horaEnParaguay", () => {
  it("usa la hora de Asunción", async () => {
    const { horaEnParaguay } = await import("./fechas");
    expect(horaEnParaguay(new Date("2026-12-07T23:30:00Z"))).toBe("20:30");
  });
});
