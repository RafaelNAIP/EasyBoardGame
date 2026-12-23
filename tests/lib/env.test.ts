import { describe, expect, it } from "vitest";
import { isPublicSite, parseEnv, serverApiKey } from "@/lib/env";

// F10 · bring your own key: the server key is only used when ALLOW_SERVER_KEY=true.
// Off by default: if you forget the variable on deploy, nobody uses your key.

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

// Production lock (2026-12-03): no free trial. Even if someone turns the flag on in Vercel
// by mistake, the server won't start: the owner's key never serves visitors.
// Vercel sets VERCEL=1 and VERCEL_ENV (production | preview | development) on its own.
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

// Phase P: the server key (local mode and evals) follows LLM_PROVIDER.
describe("parseEnv · provedor do servidor (Fase P)", () => {
  it("google com a flag: usa GOOGLE_GENERATIVE_AI_API_KEY", () => {
    const env = parseEnv({
      LLM_PROVIDER: "google",
      LLM_MODEL: "gemini-3.5-flash-lite",
      ALLOW_SERVER_KEY: "true",
      GOOGLE_GENERATIVE_AI_API_KEY: "g-key",
      ANTHROPIC_API_KEY: "sk-ant-x",
    });
    expect(serverApiKey(env)).toBe("g-key");
  });

  it("openai com a flag: usa OPENAI_API_KEY", () => {
    const env = parseEnv({ LLM_PROVIDER: "openai", LLM_MODEL: "gpt-6-luna", ALLOW_SERVER_KEY: "true", OPENAI_API_KEY: "o-key" });
    expect(serverApiKey(env)).toBe("o-key");
  });

  it("google com a flag e sem a chave do Google → erro claro", () => {
    expect(() =>
      parseEnv({ LLM_PROVIDER: "google", LLM_MODEL: "gemini-3.5-flash-lite", ALLOW_SERVER_KEY: "true" }),
    ).toThrow(/GOOGLE_GENERATIVE_AI_API_KEY/);
  });

  it("sem a flag, nenhum provedor exige chave (deploy)", () => {
    expect(() => parseEnv({ LLM_PROVIDER: "openai", LLM_MODEL: "gpt-6-luna" })).not.toThrow();
    expect(() => parseEnv({ LLM_PROVIDER: "google", LLM_MODEL: "gemini-3.5-flash-lite" })).not.toThrow();
  });

  it("modelo de um provedor com LLM_PROVIDER de outro → erro claro", () => {
    expect(() => parseEnv({ LLM_PROVIDER: "anthropic", LLM_MODEL: "gemini-3.5-flash-lite" })).toThrow(/LLM_MODEL/);
    expect(() => parseEnv({ LLM_PROVIDER: "google", LLM_MODEL: "claude-haiku-5-5" })).toThrow(/LLM_MODEL/);
  });
});

// Phase 7 (M7): the PostHog variables go through the same Zod check as the rest, so the server
// never reads process.env on its own. Empty key = PostHog off; a host that is not https = EU.
describe("parseEnv · PostHog", () => {
  it("sem chave, vazia ou só espaços → desligado (undefined)", () => {
    expect(parseEnv({}).NEXT_PUBLIC_POSTHOG_KEY).toBeUndefined();
    expect(parseEnv({ NEXT_PUBLIC_POSTHOG_KEY: "" }).NEXT_PUBLIC_POSTHOG_KEY).toBeUndefined();
    expect(parseEnv({ NEXT_PUBLIC_POSTHOG_KEY: "   " }).NEXT_PUBLIC_POSTHOG_KEY).toBeUndefined();
  });

  it("chave preenchida → a mesma chave, sem espaços nas pontas", () => {
    expect(parseEnv({ NEXT_PUBLIC_POSTHOG_KEY: " phc_abc " }).NEXT_PUBLIC_POSTHOG_KEY).toBe("phc_abc");
  });

  it.each([undefined, "", "   ", "http://eu.i.posthog.com", "eu.i.posthog.com"])(
    'host %j → região EU',
    (host) => {
      expect(parseEnv({ NEXT_PUBLIC_POSTHOG_HOST: host }).NEXT_PUBLIC_POSTHOG_HOST).toBe("https://eu.i.posthog.com");
    },
  );

  it("host https → mantido", () => {
    expect(parseEnv({ NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com" }).NEXT_PUBLIC_POSTHOG_HOST).toBe(
      "https://us.i.posthog.com",
    );
  });
});

describe("isPublicSite (deploy da Vercel com endereço público)", () => {
  it.each([
    ["production", true],
    ["preview", true],
    ["development", false],
  ])("VERCEL=1 e VERCEL_ENV=%s → %s", (vercelEnv, expected) => {
    expect(isPublicSite(parseEnv({ VERCEL: "1", VERCEL_ENV: vercelEnv }))).toBe(expected);
  });

  it("no computador e no CI (sem VERCEL, ou em branco): false", () => {
    expect(isPublicSite(parseEnv({}))).toBe(false);
    expect(isPublicSite(parseEnv({ VERCEL: "", VERCEL_ENV: "" }))).toBe(false);
    expect(isPublicSite(parseEnv({ VERCEL_ENV: "production" }))).toBe(false);
  });
});
