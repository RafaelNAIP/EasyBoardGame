import { describe, expect, it, vi } from "vitest";
import { FRIENDLY_ERRORS, FRIENDLY_ERRORS_BY_LOCALE, friendlyErrors } from "@/lib/llm/friendly-errors";
import { routing } from "@/i18n/routing";

// Phase L: the route answers errors in the site language. One set of messages per site language,
// with the same keys; pt-BR stays the default (FRIENDLY_ERRORS).

describe("mensagens de erro por idioma", () => {
  it("existe um conjunto para cada idioma do site", () => {
    expect(Object.keys(FRIENDLY_ERRORS_BY_LOCALE).sort()).toEqual([...routing.locales].sort());
  });

  it("os dois idiomas têm as mesmas chaves, nenhuma vazia", () => {
    const pt = Object.keys(FRIENDLY_ERRORS_BY_LOCALE["pt-BR"]).sort();
    expect(Object.keys(FRIENDLY_ERRORS_BY_LOCALE.en).sort()).toEqual(pt);
    for (const set of Object.values(FRIENDLY_ERRORS_BY_LOCALE)) {
      for (const msg of Object.values(set)) expect(msg.trim()).not.toBe("");
    }
  });

  it("o inglês é tradução: nenhuma mensagem igual ao português", () => {
    const pt = FRIENDLY_ERRORS_BY_LOCALE["pt-BR"];
    const en = FRIENDLY_ERRORS_BY_LOCALE.en;
    const same = (Object.keys(pt) as Array<keyof typeof pt>).filter((k) => pt[k] === en[k]);
    expect(same).toEqual([]);
  });

  it("nenhuma mensagem se repete entre idiomas (o navegador reconhece cada uma pelo texto)", () => {
    const all = Object.values(FRIENDLY_ERRORS_BY_LOCALE).flatMap((s) => Object.values(s));
    expect(new Set(all).size).toBe(all.length);
  });

  it("FRIENDLY_ERRORS continua sendo o português (padrão)", () => {
    expect(FRIENDLY_ERRORS).toBe(FRIENDLY_ERRORS_BY_LOCALE["pt-BR"]);
  });

  it("friendlyErrors(idioma) devolve o conjunto do idioma; desconhecido → português", () => {
    expect(friendlyErrors("en").rateLimited).toBe(
      "Too many questions in a short time. Wait a few seconds and try again.",
    );
    expect(friendlyErrors("en").questionTooLong).toMatch(/2,000 characters/);
    expect(friendlyErrors("pt-BR")).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors("fr")).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors(undefined)).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors(42)).toBe(FRIENDLY_ERRORS);
    // Inherited object keys are not languages (the body comes from the client).
    expect(friendlyErrors("toString")).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors("__proto__")).toBe(FRIENDLY_ERRORS);
  });
});

// Phase P: the messages that name the provider (key, permission, credit) come in each provider's
// version; the rest is the same for all. Anthropic keeps exactly the old set.
describe("friendlyErrors · por provedor (Fase P)", () => {
  const NAMED = ["missingKey", "invalidKey", "keyRejected", "forbidden", "modelNeedsOwnKey", "noCredit"] as const;

  it("anthropic, ou sem provedor, devolve o mesmo conjunto de antes", () => {
    for (const locale of ["pt-BR", "en"]) {
      expect(friendlyErrors(locale, "anthropic")).toBe(friendlyErrors(locale));
    }
  });

  it("provedor desconhecido → o conjunto da Anthropic", () => {
    expect(friendlyErrors("pt-BR", "llama")).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors("pt-BR", 42)).toBe(FRIENDLY_ERRORS);
  });

  it("Google e OpenAI em português", () => {
    expect(friendlyErrors("pt-BR", "google").keyRejected).toBe(
      "O Google não aceitou essa chave. Confira se ela está certa e ativa.",
    );
    expect(friendlyErrors("pt-BR", "openai").keyRejected).toBe(
      "A OpenAI não aceitou essa chave. Confira se ela está certa e ativa.",
    );
    expect(friendlyErrors("pt-BR", "google").missingKey).toBe(
      "Para usar o chat com o Gemini, informe sua chave do Google AI Studio.",
    );
    expect(friendlyErrors("pt-BR", "openai").noCredit).toBe(
      "Sua conta da OpenAI está sem saldo. Adicione créditos no painel da OpenAI.",
    );
  });

  it("Google e OpenAI em inglês", () => {
    expect(friendlyErrors("en", "google").keyRejected).toBe(
      "Google didn't accept this key. Check that it's correct and active.",
    );
    expect(friendlyErrors("en", "openai").forbidden).toBe(
      "This OpenAI key doesn't have permission for this model.",
    );
  });

  it.each(["pt-BR", "en"])("%s: cada mensagem com nome cita o próprio provedor e nenhum outro", (locale) => {
    const names = { anthropic: "Anthropic", google: "Google", openai: "OpenAI" } as const;
    for (const [provider, name] of Object.entries(names)) {
      const set = friendlyErrors(locale, provider);
      for (const key of NAMED) {
        expect(set[key], `${provider}.${key}`).toContain(name);
        for (const other of Object.values(names).filter((n) => n !== name)) {
          expect(set[key], `${provider}.${key}`).not.toContain(other);
        }
      }
    }
  });

  it("as mensagens sem nome de provedor são iguais para os três", () => {
    for (const locale of ["pt-BR", "en"]) {
      const a = friendlyErrors(locale, "anthropic");
      for (const provider of ["google", "openai"]) {
        const set = friendlyErrors(locale, provider);
        for (const key of Object.keys(a) as (keyof typeof a)[]) {
          if ((NAMED as readonly string[]).includes(key)) continue;
          expect(set[key], `${provider}.${key}`).toBe(a[key]);
        }
      }
    }
  });

  it("modelo inválido cita os três tipos de modelo aceitos", () => {
    expect(FRIENDLY_ERRORS.invalidModel).toMatch(/Claude.*Gemini.*GPT/);
    expect(friendlyErrors("en").invalidModel).toMatch(/Claude.*Gemini.*GPT/);
  });
});

// The limit is written once (MAX_QUESTION_CHARS); the messages format it in each language.
describe("questionTooLong vem de MAX_QUESTION_CHARS", () => {
  it("troca o número ao mudar o limite, formatado no idioma", async () => {
    vi.resetModules();
    vi.doMock("@/lib/core/limits", async (orig) => ({
      ...(await orig<typeof import("@/lib/core/limits")>()),
      MAX_QUESTION_CHARS: 3500,
    }));
    try {
      const mod = await import("@/lib/llm/friendly-errors");
      expect(mod.FRIENDLY_ERRORS_BY_LOCALE["pt-BR"].questionTooLong).toBe(
        "Sua pergunta passou de 3.500 caracteres. Encurte e tente de novo.",
      );
      expect(mod.FRIENDLY_ERRORS_BY_LOCALE.en.questionTooLong).toBe(
        "Your question is over 3,500 characters. Shorten it and try again.",
      );
    } finally {
      vi.doUnmock("@/lib/core/limits");
      vi.resetModules();
    }
  });

  it("com o limite de hoje (2000) mantém o texto de sempre", () => {
    expect(FRIENDLY_ERRORS.questionTooLong).toBe("Sua pergunta passou de 2.000 caracteres. Encurte e tente de novo.");
    expect(friendlyErrors("en").questionTooLong).toBe("Your question is over 2,000 characters. Shorten it and try again.");
  });
});

// A2: stable codes of the 400/404/500 errors, one friendly message per language.
describe("friendlyErrors · erros de requisição, jogo e servidor (A2)", () => {
  const KEYS = ["invalidRequest", "gameNotFound", "manualUnavailable", "internalError"] as const;

  it.each(KEYS)("%s existe nos dois idiomas, não vazia e traduzida", (key) => {
    const pt = friendlyErrors("pt-BR")[key];
    const en = friendlyErrors("en")[key];
    expect(pt.length).toBeGreaterThan(5);
    expect(en.length).toBeGreaterThan(5);
    expect(en).not.toBe(pt);
  });

  it("a mensagem de jogo inexistente continua começando por 'Jogo não encontrado' (os evals leem)", () => {
    expect(FRIENDLY_ERRORS.gameNotFound).toMatch(/^Jogo não encontrado/);
  });
});
