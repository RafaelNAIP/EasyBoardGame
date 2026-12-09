import { describe, expect, it } from "vitest";
import { chatErrorMessage } from "@/lib/ui/chat-error";
import { FRIENDLY_ERRORS, friendlyErrors } from "@/lib/llm/friendly-errors";

describe("chatErrorMessage", () => {
  it.each(Object.values(FRIENDLY_ERRORS))("mensagem amigável do servidor passa intacta: %s", (msg) => {
    expect(chatErrorMessage(new Error(msg))).toBe(msg);
  });

  it("corpo JSON de erro HTTP sem texto nosso → genérica, sem mostrar JSON", () => {
    const msg = chatErrorMessage(new Error('{"error":"Jogo não encontrado: fantasma"}'));
    expect(msg).toBe(FRIENDLY_ERRORS.generic);
  });

  // A2: 400/404/500 now carry a friendly message and a code, like the 401.
  it.each([
    ["invalid_request", FRIENDLY_ERRORS.invalidRequest],
    ["game_not_found", FRIENDLY_ERRORS.gameNotFound],
    ["manual_unavailable", FRIENDLY_ERRORS.manualUnavailable],
    ["internal_error", FRIENDLY_ERRORS.internalError],
  ])("corpo JSON do erro %s → a mensagem amigável que veio nele", (code, error) => {
    expect(chatErrorMessage(new Error(JSON.stringify({ code, error })))).toBe(error);
  });

  // F10: our route's 401 (no key / malformed key) carries the friendly message in the JSON.
  it.each([
    ["missing_key", FRIENDLY_ERRORS.missingKey],
    ["invalid_key", FRIENDLY_ERRORS.invalidKey],
  ])("corpo JSON do 401 (%s) → a mensagem amigável que veio nele", (code, error) => {
    expect(chatErrorMessage(new Error(JSON.stringify({ code, error })))).toBe(error);
  });

  it("corpo JSON com texto que não é das FRIENDLY_ERRORS → genérica", () => {
    const msg = chatErrorMessage(new Error(JSON.stringify({ code: "missing_key", error: "sk-ant-vazou" })));
    expect(msg).toBe(FRIENDLY_ERRORS.generic);
  });

  it("JSON que não é objeto ou sem campo error → genérica", () => {
    for (const raw of ["[]", "null", '"texto"', '{"code":"missing_key"}', '{"error":42}']) {
      expect(chatErrorMessage(new Error(raw))).toBe(FRIENDLY_ERRORS.generic);
    }
  });

  it("erro de rede do navegador → genérica", () => {
    expect(chatErrorMessage(new TypeError("Failed to fetch"))).toBe(FRIENDLY_ERRORS.generic);
  });

  it("valores que não são Error → genérica", () => {
    for (const e of [undefined, null, "texto", 42, {}]) expect(chatErrorMessage(e)).toBe(FRIENDLY_ERRORS.generic);
  });

  it("mensagem amigável com espaços em volta ainda é reconhecida", () => {
    expect(chatErrorMessage(new Error(`  ${FRIENDLY_ERRORS.overloaded}\n`))).toBe(FRIENDLY_ERRORS.overloaded);
  });
});

describe("chatErrorMessage · idioma do site", () => {
  const EN = friendlyErrors("en");

  it("mensagem em inglês do servidor passa intacta", () => {
    expect(chatErrorMessage(new Error(EN.overloaded), "en")).toBe(EN.overloaded);
    expect(chatErrorMessage(new Error(JSON.stringify({ code: "missing_key", error: EN.missingKey })), "en")).toBe(
      EN.missingKey,
    );
  });

  it("erro desconhecido em inglês → genérica em inglês", () => {
    expect(chatErrorMessage(new TypeError("Failed to fetch"), "en")).toBe(EN.generic);
    expect(chatErrorMessage(new Error('{"error":"Jogo não encontrado"}'), "en")).toBe(EN.generic);
  });

  it("sem idioma → genérica em português", () => {
    expect(chatErrorMessage(new TypeError("Failed to fetch"))).toBe(FRIENDLY_ERRORS.generic);
  });
});

// Phase P: the Google and OpenAI versions of the messages also reach the screen as they are.
describe("chatErrorMessage · mensagens de cada provedor", () => {
  it.each([
    ["pt-BR", "google"],
    ["pt-BR", "openai"],
    ["en", "google"],
    ["en", "openai"],
  ])("%s/%s: no meio do stream e no corpo de um 401", (locale, provider) => {
    const set = friendlyErrors(locale, provider);
    expect(chatErrorMessage(new Error(set.keyRejected), locale)).toBe(set.keyRejected);
    const http = new Error(JSON.stringify({ code: "missing_key", error: set.missingKey }));
    expect(chatErrorMessage(http, locale)).toBe(set.missingKey);
  });
});
