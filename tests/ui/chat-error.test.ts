import { describe, expect, it } from "vitest";
import { chatErrorMessage } from "@/lib/ui/chat-error";
import { FRIENDLY_ERRORS } from "@/lib/llm/friendly-errors";

describe("chatErrorMessage", () => {
  it.each(Object.values(FRIENDLY_ERRORS))("mensagem amigável do servidor passa intacta: %s", (msg) => {
    expect(chatErrorMessage(new Error(msg))).toBe(msg);
  });

  it("corpo JSON de erro HTTP (400/404/500) → genérica, sem mostrar JSON", () => {
    const msg = chatErrorMessage(new Error('{"error":"Jogo não encontrado: fantasma"}'));
    expect(msg).toBe(FRIENDLY_ERRORS.generic);
  });

  // F10: o 401 da nossa rota (sem chave / chave malformada) traz a mensagem amigável no JSON.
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
