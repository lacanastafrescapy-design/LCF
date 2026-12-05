import { describe, expect, it } from "vitest";
import { esquemaAjustes } from "./validation";

const base = {
  margen_porcentaje: "25",
  redondeo: "500",
  hora_corte: "20:00",
  dias_reparto: [3, 1, 2, 5],
  datos_transferencia: "",
};

describe("esquemaAjustes", () => {
  it("acepta datos válidos y coma decimal", () => {
    const r = esquemaAjustes.parse({ ...base, margen_porcentaje: "12,5" });
    expect(r).toEqual({
      margen_porcentaje: 12.5,
      redondeo: 500,
      hora_corte: "20:00",
      dias_reparto: [1, 2, 3, 5],
      datos_transferencia: null,
    });
  });
  it("rechaza margen negativo, redondeo raro y hora inválida", () => {
    expect(esquemaAjustes.safeParse({ ...base, margen_porcentaje: "-1" }).success).toBe(false);
    expect(esquemaAjustes.safeParse({ ...base, margen_porcentaje: "abc" }).success).toBe(false);
    expect(esquemaAjustes.safeParse({ ...base, redondeo: "7" }).success).toBe(false);
    expect(esquemaAjustes.safeParse({ ...base, hora_corte: "25:00" }).success).toBe(false);
    expect(esquemaAjustes.safeParse({ ...base, dias_reparto: [] }).success).toBe(false);
  });
});
