import { describe, expect, it } from "vitest";
import { configSupabase } from "./env";

describe("configSupabase", () => {
  it("devuelve null si falta la configuración", () => {
    expect(configSupabase({})).toBeNull();
    expect(
      configSupabase({
        NEXT_PUBLIC_SUPABASE_URL: "no-es-url",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "x",
      }),
    ).toBeNull();
  });
  it("lee URL y clave pública", () => {
    expect(
      configSupabase({
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_1234567890abcdef",
      }),
    ).toEqual({ url: "https://abc.supabase.co", clave: "sb_publishable_1234567890abcdef" });
  });
});
