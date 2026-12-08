import { describe, expect, it } from "vitest";
import { limpiarTranscripcion, textoDeRespuesta } from "./foto";

describe("limpiarTranscripcion", () => {
  it("saca markdown, viñetas y la frase de cortesía", () => {
    const t =
      "Aquí está la transcripción:\n```\nPedido 01 Ana Prueba\n- 3 zanahorias\n* 1 kg batata\n\n• 1/2 cebolla\n```";
    expect(limpiarTranscripcion(t)).toBe(
      "Pedido 01 Ana Prueba\n3 zanahorias\n1 kg batata\n1/2 cebolla",
    );
  });
  it("no confunde una cantidad con una numeración", () => {
    expect(limpiarTranscripcion("1. tomate\n2 lechugas")).toBe("tomate\n2 lechugas");
    expect(limpiarTranscripcion("2 kg papa")).toBe("2 kg papa");
  });
});

describe("textoDeRespuesta", () => {
  it("lee los formatos de Workers AI", () => {
    expect(textoDeRespuesta({ response: "hola" })).toBe("hola");
    expect(textoDeRespuesta({ choices: [{ message: { content: "chau" } }] })).toBe("chau");
    expect(textoDeRespuesta(null)).toBe("");
  });
});
