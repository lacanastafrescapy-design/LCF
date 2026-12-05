import { describe, expect, it } from "vitest";
import {
  enlaceWhatsApp,
  mensajeSaludo,
  mostrarTelefono,
  normalizarDocumento,
  normalizarTelefono,
} from "./rules";

describe("normalizarTelefono", () => {
  it.each([
    ["0981 123 456", "595981123456"],
    ["981123456", "595981123456"],
    ["+595 981 123-456", "595981123456"],
    ["595981123456", "595981123456"],
    ["(021) 123 456", "59521123456"],
  ])("%s → %s", (entrada, salida) => {
    expect(normalizarTelefono(entrada)).toBe(salida);
  });

  it.each(["", "123", "abc", "0981 12"])("rechaza %j", (entrada) => {
    expect(normalizarTelefono(entrada)).toBeNull();
  });
});

describe("mostrarTelefono", () => {
  it("lo muestra como se escribe en Paraguay", () => {
    expect(mostrarTelefono("595981123456")).toBe("0981 123 456");
  });
});

describe("enlaceWhatsApp", () => {
  it("arma el enlace con el mensaje codificado", () => {
    expect(enlaceWhatsApp("595981123456", "Hola Ana!")).toBe(
      "https://wa.me/595981123456?text=Hola%20Ana!",
    );
    expect(enlaceWhatsApp("595981123456")).toBe("https://wa.me/595981123456");
  });

  it("saluda con el primer nombre", () => {
    expect(mensajeSaludo("  Ana María Prueba ")).toMatch(/^¡Hola Ana! 👋/);
  });
});

describe("normalizarDocumento", () => {
  it.each([
    ["1.234.567", "1234567"],
    ["80012345-6", "80012345-6"],
  ])("%s → %s", (entrada, salida) => {
    expect(normalizarDocumento(entrada)).toBe(salida);
  });

  it("rechaza letras", () => {
    expect(normalizarDocumento("ABC123")).toBeNull();
  });
});

describe("mostrarDias", () => {
  it("muestra los días en orden y en castellano", async () => {
    const { mostrarDias } = await import("./rules");
    expect(mostrarDias([])).toBe("Cualquier día");
    expect(mostrarDias([3])).toBe("Miércoles");
    expect(mostrarDias([3, 1])).toBe("Lunes y Miércoles");
    expect(mostrarDias([1, 3, 5])).toBe("Lunes, Miércoles y Viernes");
  });
});

describe("WhatsApp Business en Android", () => {
  it("apunta al paquete de WhatsApp Business con respaldo a wa.me", async () => {
    const { enlaceWhatsAppBusinessAndroid } = await import("./rules");
    const e = enlaceWhatsAppBusinessAndroid("595981000000", "Hola ñ");
    expect(e).toMatch(/^intent:\/\/send\/\?phone=595981000000&text=Hola%20%C3%B1#Intent;/);
    expect(e).toContain("package=com.whatsapp.w4b");
    expect(e).toContain(
      `S.browser_fallback_url=${encodeURIComponent("https://wa.me/595981000000?text=Hola%20%C3%B1")}`,
    );
  });
  it("Grupo Petra no paga envío", async () => {
    const { pagaEnvio } = await import("./rules");
    expect(pagaEnvio("petra")).toBe(false);
    expect(pagaEnvio("empresa")).toBe(true);
  });
});
