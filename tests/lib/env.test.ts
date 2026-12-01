import { describe, expect, it } from "vitest";
import { parseEnv, serverApiKey } from "@/lib/env";

// F10 · traga sua chave: a chave do servidor só é usada quando ALLOW_SERVER_KEY=true.
// Padrão desligado: se esquecer a variável no deploy, ninguém usa a sua chave.

describe("parseEnv · ALLOW_SERVER_KEY", () => {
  it("ausente → false (padrão seguro para o deploy)", () => {
    expect(parseEnv({ ANTHROPIC_API_KEY: "sk-ant-x" }).ALLOW_SERVER_KEY).toBe(false);
  });

  it.each([
    ["true", true],
    ["false", false],
  ])('"%s" → %s', (raw, expected) => {
    expect(parseEnv({ ALLOW_SERVER_KEY: raw, ANTHROPIC_API_KEY: "sk-ant-x" }).ALLOW_SERVER_KEY).toBe(
      expected,
    );
  });

  it.each(["sim", "1", "TRUE", "yes"])('"%s" é rejeitado (só "true" ou "false")', (raw) => {
    expect(() => parseEnv({ ALLOW_SERVER_KEY: raw, ANTHROPIC_API_KEY: "sk-ant-x" })).toThrow(
      /ALLOW_SERVER_KEY/,
    );
  });

  it("deploy sem chave do servidor: ANTHROPIC_API_KEY não é obrigatória", () => {
    expect(() => parseEnv({ ALLOW_SERVER_KEY: "false" })).not.toThrow();
    expect(() => parseEnv({})).not.toThrow();
  });

  it("chave do servidor ligada sem ANTHROPIC_API_KEY → erro claro", () => {
    expect(() => parseEnv({ ALLOW_SERVER_KEY: "true" })).toThrow(/ANTHROPIC_API_KEY/);
    expect(() => parseEnv({ ALLOW_SERVER_KEY: "true", ANTHROPIC_API_KEY: "" })).toThrow(
      /ANTHROPIC_API_KEY/,
    );
  });
});

describe("serverApiKey", () => {
  it("ligada → devolve a ANTHROPIC_API_KEY", () => {
    const env = parseEnv({ ALLOW_SERVER_KEY: "true", ANTHROPIC_API_KEY: "sk-ant-servidor" });
    expect(serverApiKey(env)).toBe("sk-ant-servidor");
  });

  it("desligada → undefined, mesmo com ANTHROPIC_API_KEY definida", () => {
    const env = parseEnv({ ALLOW_SERVER_KEY: "false", ANTHROPIC_API_KEY: "sk-ant-servidor" });
    expect(serverApiKey(env)).toBeUndefined();
  });

  it("ausente → undefined", () => {
    expect(serverApiKey(parseEnv({ ANTHROPIC_API_KEY: "sk-ant-servidor" }))).toBeUndefined();
  });
});
