import { describe, expect, it } from "vitest";
import { revisarArchivo } from "./archivos";

describe("revisarArchivo", () => {
  it("acepta fotos y PDF hasta 5 MB", () => {
    expect(revisarArchivo({ type: "image/jpeg", size: 1000 })).toEqual({ extension: "jpg" });
    expect(revisarArchivo({ type: "application/pdf", size: 5 * 1024 * 1024 })).toEqual({
      extension: "pdf",
    });
  });
  it("rechaza otros tipos, archivos grandes y fotos donde va PDF", () => {
    expect("error" in revisarArchivo({ type: "text/html", size: 10 })).toBe(true);
    expect("error" in revisarArchivo({ type: "image/png", size: 6 * 1024 * 1024 })).toBe(true);
    expect("error" in revisarArchivo({ type: "image/png", size: 10 }, true)).toBe(true);
  });
});
