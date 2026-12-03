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

// Trava de produção (2026-12-03): sem teste grátis. Mesmo que alguém ligue a flag na Vercel
// por engano, o servidor não sobe: a chave do dono nunca atende visitante.
// A Vercel define VERCEL=1 e VERCEL_ENV (production | preview | development) sozinha.
describe("parseEnv · trava de produção", () => {
  const ON = { ALLOW_SERVER_KEY: "true", ANTHROPIC_API_KEY: "sk-ant-x" };

  it.each([
    ["production", { VERCEL: "1", VERCEL_ENV: "production" }],
    ["preview (URL pública também)", { VERCEL: "1", VERCEL_ENV: "preview" }],
    ["VERCEL sem VERCEL_ENV (na dúvida, trava)", { VERCEL: "1" }],
    ["VERCEL_ENV desconhecido", { VERCEL: "1", VERCEL_ENV: "staging" }],
  ])("na Vercel (%s) com a flag ligada → erro que cita a flag e a Vercel", (_n, vercel) => {
    expect(() => parseEnv({ ...ON, ...vercel })).toThrow(/ALLOW_SERVER_KEY.*Vercel/);
  });

  it("vercel dev no computador (VERCEL_ENV=development) → permitido", () => {
    expect(parseEnv({ ...ON, VERCEL: "1", VERCEL_ENV: "development" }).ALLOW_SERVER_KEY).toBe(true);
  });

  it("na Vercel com a flag desligada ou ausente → sobe normal, sem chave do servidor", () => {
    const off = parseEnv({ VERCEL: "1", VERCEL_ENV: "production", ALLOW_SERVER_KEY: "false", ANTHROPIC_API_KEY: "sk-ant-x" });
    expect(serverApiKey(off)).toBeUndefined();
    const absent = parseEnv({ VERCEL: "1", VERCEL_ENV: "production", ANTHROPIC_API_KEY: "sk-ant-x" });
    expect(serverApiKey(absent)).toBeUndefined();
  });

  it("fora da Vercel (VERCEL ausente ou vazio) → a flag funciona", () => {
    expect(serverApiKey(parseEnv(ON))).toBe("sk-ant-x");
    expect(serverApiKey(parseEnv({ ...ON, VERCEL: "" }))).toBe("sk-ant-x");
  });

  it("a mensagem não mostra a chave", () => {
    expect(() => parseEnv({ ...ON, VERCEL: "1", VERCEL_ENV: "production" })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("sk-ant-x") }),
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
